import { createFileRoute } from "@tanstack/react-router";
import { orderChargePlan } from "@/lib/payments/booking-deposit.server";
import { chargeMatches, alreadySettled } from "@/lib/payments/charge-plan";
import { orderBookingConfirmation } from "@/lib/bookings/confirmation.server";
import { confirmationSearch as appointmentSearch } from "@/lib/bookings/confirmation";

export const Route = createFileRoute("/api/public/payments/tap-redirect")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const tapId = url.searchParams.get("tap_id");
        const orderId = url.searchParams.get("order_id");
        const brandId = url.searchParams.get("brand_id");

        if (!tapId || !orderId || !brandId) {
          return new Response("Missing tap_id, order_id, or brand_id parameters.", { status: 400 });
        }

        try {
          // Dynamically load supabaseAdmin
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

          // 1. Get brand slug
          const { data: brand, error: brandError } = await supabaseAdmin
            .from("brands")
            .select("slug")
            .eq("id", brandId)
            .maybeSingle();

          if (brandError || !brand) {
            throw new Error(`Brand not found: ${brandError?.message || ""}`);
          }

          const brandSlug = brand.slug;

          // 2. Fetch Tap credentials to verify the payment status
          const { data: credentialRows, error: credError } = await (supabaseAdmin.rpc as any)(
            "get_integration_credential_secret",
            { p_brand_id: brandId, p_provider: "tap" },
          );
          const credential = credentialRows?.[0];

          if (credError || !credential || !credential.api_key) {
            throw new Error("Tap Payments integration is not active or configured.");
          }

          // 3. Query Tap Charges API for the status
          const tapRes = await fetch(
            `https://api.tap.company/v2/charges/${encodeURIComponent(tapId)}`,
            {
              method: "GET",
              headers: {
                Authorization: `Bearer ${credential.api_key}`,
                "Content-Type": "application/json",
              },
            },
          );

          if (!tapRes.ok) {
            throw new Error(`Failed to fetch charge status from Tap: ${await tapRes.text()}`);
          }

          const chargeData = await tapRes.json<{
            status?: string;
            amount?: number | string;
            currency?: string;
            metadata?: { order_id?: string; brand_id?: string };
          }>();
          const chargeStatus = chargeData.status?.toUpperCase();

          if (
            chargeData.metadata?.order_id !== orderId ||
            chargeData.metadata?.brand_id !== brandId
          ) {
            return new Response("Payment metadata verification failure.", { status: 400 });
          }

          const { data: order, error: orderError } = await supabaseAdmin
            .from("orders")
            .select(
              "id, total, gift_card_paid, advance_paid, payment_status, status, currency, payment_gateway_reference, fulfillment_method, digital_delivery_channel",
            )
            .eq("id", orderId)
            .eq("brand_id", brandId)
            .maybeSingle();

          if (orderError || !order || order.payment_gateway_reference !== tapId) {
            return new Response("Payment reference verification failure.", { status: 400 });
          }

          // Verify amount and currency to prevent altered charge exploitation. A
          // booking with a deposit was charged only its deposit (charge-plan).
          const plan = await orderChargePlan(supabaseAdmin, order, brandId);
          if (!chargeMatches(chargeData.amount, plan)) {
            console.error("[Tap Redirect Amount Mismatch]:", {
              chargeAmount: chargeData.amount,
              expected: plan.amount,
              orderId,
            });
            return new Response("Payment amount verification failure.", { status: 400 });
          }
          const expectedCurrency = (order.currency || "BHD").toUpperCase();
          const chargeCurrency = (chargeData.currency || "").toUpperCase();
          if (chargeCurrency !== expectedCurrency) {
            console.error("[Tap Redirect Currency Mismatch]:", {
              chargeCurrency,
              expectedCurrency,
              orderId,
            });
            return new Response("Payment currency verification failure.", { status: 400 });
          }

          // 4. Handle success vs failure
          if (chargeStatus === "CAPTURED" || chargeStatus === "SUCCESS") {
            // Paid (or its booking's deposit paid) and confirmed
            const { data: transitioned, error: updateError } = await supabaseAdmin.rpc(
              "reconcile_verified_tap_order",
              {
                p_order_id: orderId,
                p_brand_id: brandId,
                p_charge_id: tapId,
                p_verified_status: chargeStatus,
                p_verified_amount: Number(chargeData.amount),
                p_verified_currency: chargeCurrency,
              },
            );

            if (updateError) {
              console.error("[Tap Redirect Update Error]:", updateError);
              return new Response("Payment was verified but the order update failed.", {
                status: 500,
              });
            }

            if (transitioned !== true) {
              const { data: latest } = await supabaseAdmin
                .from("orders")
                .select("payment_status, advance_paid, status, payment_gateway_reference")
                .eq("id", orderId)
                .eq("brand_id", brandId)
                .maybeSingle();
              if (
                !latest ||
                latest.payment_gateway_reference !== tapId ||
                ["cancelled", "canceled", "returned", "refunded", "deleted"].includes(
                  String(latest.status).toLowerCase(),
                ) ||
                !alreadySettled(latest.payment_status, plan, latest.advance_paid)
              ) {
                console.error("[Tap payment needs merchant review]", {
                  orderId,
                  brandId,
                  chargeId: tapId,
                });
                return new Response("Payment verified; order needs merchant review.", {
                  status: 409,
                });
              }
            }
            // A booking's appointment shows on the thank-you page too.
            const appointment = await orderBookingConfirmation(supabaseAdmin, orderId, brandId);
            const confirmationSearch = new URLSearchParams({
              payment: "success",
              fulfillment: order.fulfillment_method || "delivery",
              channel: order.digital_delivery_channel || "email",
              ...(appointment ? appointmentSearch(appointment) : {}),
            });

            // Build confirmation messaging from the persisted order rather than
            // stale or missing client-side checkout state.
            return new Response(null, {
              status: 302,
              headers: {
                Location: `/${brandSlug}/thank-you/${orderId}?${confirmationSearch.toString()}`,
              },
            });
          } else {
            const terminalFailureStatuses = new Set([
              "ABANDONED",
              "CANCELLED",
              "DECLINED",
              "FAILED",
              "RESTRICTED",
              "TIMEDOUT",
              "VOID",
            ]);
            const paymentError = terminalFailureStatuses.has(chargeStatus || "")
              ? "failed"
              : "pending";
            console.warn(
              `[Tap Payment Non-success]: Order ${orderId}, Status: ${chargeStatus || "UNKNOWN"}`,
            );

            if (terminalFailureStatuses.has(chargeStatus || "")) {
              const { error: cancelError } = await supabaseAdmin.rpc(
                "reconcile_verified_tap_order",
                {
                  p_order_id: orderId,
                  p_brand_id: brandId,
                  p_charge_id: tapId,
                  p_verified_status: chargeStatus || "",
                  p_verified_amount: 0,
                  p_verified_currency: chargeCurrency,
                },
              );
              if (cancelError) {
                console.error("[Tap Redirect Cancellation Error]:", cancelError);
                return new Response("Payment failed but order cancellation failed.", {
                  status: 500,
                });
              }
            }

            // Retain the order for reconciliation. A redirect must never destroy an
            // order, especially while the gateway status may still be transient.
            return new Response(null, {
              status: 302,
              headers: {
                Location: `/${brandSlug}/checkout?payment_error=${paymentError}&order_id=${orderId}`,
              },
            });
          }
        } catch (err: any) {
          console.error("[Tap Redirect Endpoint Crash]:", err);
          return new Response(`Payment Redirect Error: ${err.message}`, { status: 500 });
        }
      },
    },
  },
});

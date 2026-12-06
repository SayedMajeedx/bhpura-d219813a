import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { chargeRefundProblem, judgeTapRefund, tapRefundBody } from "@/lib/payments/tap-refund";

/**
 * Refunds a cancelled order to the card that paid it, through Tap (migration 20270106100000).
 *
 * The database decides who may and how much (`begin_order_tap_refund`, asked as the person, holds
 * the amount as pending so a second press cannot refund it twice); the server reads the store's
 * Tap key, checks the charge Tap holds, asks Tap for the refund, and tells the database what Tap
 * said (`finish_order_tap_refund`, service role only). A refund Tap refuses frees the amount again.
 */

const Input = z.object({
  orderId: z.string().uuid(),
  amount: z.number().positive().max(1_000_000),
  note: z.string().trim().max(500).optional(),
  requestId: z.string().uuid(),
});

type Begun = {
  refund_id: string;
  status: string;
  brand_id: string;
  charge_id: string | null;
  currency: string | null;
  amount: number | string;
};

export type CardRefundResult = {
  refundId: string;
  status: "recorded" | "failed";
  failure?: string;
};

export const refundOrderToCard = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((raw: unknown) => Input.parse(raw))
  .handler(async ({ data, context }): Promise<CardRefundResult> => {
    const { data: begunRaw, error: beginError } = await context.supabase.rpc(
      "begin_order_tap_refund",
      {
        p_order_id: data.orderId,
        p_amount: data.amount,
        p_note: data.note || undefined,
        p_request_id: data.requestId,
      },
    );
    if (beginError) throw new Error(String(beginError.message ?? "REFUND_FAILED"));
    const begun = begunRaw as unknown as Begun;
    // The same request again: answer what it became.
    if (begun.status === "recorded" || begun.status === "failed") {
      return { refundId: begun.refund_id, status: begun.status };
    }

    const { enforceMutationSafeguard } = await import("@/lib/impersonation.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const finish = async (
      ok: boolean,
      tapId: string | null,
      tapStatus: string | null,
      failure?: string,
    ) => {
      const { error } = await (supabaseAdmin.rpc as CallableFunction)("finish_order_tap_refund", {
        p_refund_id: begun.refund_id,
        p_ok: ok,
        p_provider_refund_id: tapId,
        p_provider_status: tapStatus,
        p_failure: failure ?? null,
      });
      if (error) throw new Error(`REFUND_NOT_RECORDED: ${error.message}`);
      return ok
        ? ({ refundId: begun.refund_id, status: "recorded" } as const)
        : ({ refundId: begun.refund_id, status: "failed", failure } as const);
    };

    try {
      await enforceMutationSafeguard(context.supabase, context.userId, begun.brand_id);
    } catch (error) {
      await finish(false, null, null, "Not allowed while viewing another store");
      throw error;
    }

    const { data: credential, error: keyError } = await (supabaseAdmin.rpc as CallableFunction)(
      "get_integration_credential_secret",
      { p_brand_id: begun.brand_id, p_provider: "tap" },
    );
    const row = Array.isArray(credential) ? credential[0] : null;
    const apiKey = row && typeof row.api_key === "string" ? row.api_key : null;
    if (keyError || !apiKey || !begun.charge_id) {
      return finish(false, null, null, "TAP_NOT_CONNECTED: the store's Tap account is not set up");
    }

    const amount = Number(begun.amount);
    const chargeResponse = await fetch(
      `https://api.tap.company/v2/charges/${encodeURIComponent(begun.charge_id)}`,
      { headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json" } },
    ).catch(() => null);
    if (!chargeResponse || !chargeResponse.ok) {
      return finish(false, null, null, "Tap could not be reached to check the card payment");
    }
    const problem = chargeRefundProblem(await chargeResponse.json(), {
      amount,
      currency: begun.currency,
    });
    if (problem) return finish(false, null, null, problem);

    const refundResponse = await fetch("https://api.tap.company/v2/refunds", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(
        tapRefundBody({
          chargeId: begun.charge_id,
          amount,
          currency: begun.currency ?? "BHD",
          reason: data.note || "Order cancelled",
          refundId: begun.refund_id,
          orderId: data.orderId,
        }),
      ),
    }).catch(() => null);
    if (!refundResponse) {
      // Nothing is known of the refund: the amount stays held until it is looked at.
      throw new Error("TAP_UNREACHABLE");
    }
    const verdict = judgeTapRefund(
      refundResponse.status,
      await refundResponse.json().catch(() => null),
    );
    return verdict.ok
      ? finish(true, verdict.id, verdict.status)
      : finish(false, null, verdict.status, verdict.failure);
  });

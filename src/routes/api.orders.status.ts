import { createFileRoute } from "@tanstack/react-router";
import { friendlyError } from "@/lib/friendly-error";
import type { Json } from "@/integrations/supabase/types";

/**
 * Moves an order's stage for a page that still calls the server for it (one left open across the
 * release of migration 20270104100000). The screens now call the database's `set_order_stage`
 * themselves; this route only hands the request to it, as the person who sent it, so the same
 * rules hold: who may, the order's kind, a closed order stays closed, payment first (an admin's
 * override is the database's to weigh), and the status set from the stage. It once wrote the
 * columns itself with the service role, with its own copy of some of those rules.
 *
 * A payment status is never set here: a transfer is approved by approve_benefit_payment and a
 * balance collected by courier_complete_delivery, each recording the amount.
 */

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

export const Route = createFileRoute("/api/orders/status")({
  server: {
    handlers: {
      PATCH: async ({ request }) => {
        try {
          const authHeader = request.headers.get("authorization");
          const token = authHeader?.startsWith("Bearer ")
            ? authHeader.slice("Bearer ".length).trim()
            : "";
          if (!token) return json({ error: "Unauthorized" }, 401);

          const body = await request.json<{
            id?: string;
            payment_status?: string;
            fulfillment_status?: string;
            status?: string;
            assigned_to?: string | null;
            delivery_notes?: string | null;
            admin_override?: boolean;
          }>();

          if (!body.id) return json({ error: "Missing order id" }, 400);

          if (body.payment_status !== undefined) {
            return json(
              {
                error:
                  "Payment is recorded by approving the transfer or collecting the balance, not by a status change. Reload the page and try again.",
                error_ar:
                  "يُسجَّل الدفع باعتماد التحويل أو تحصيل المتبقي، وليس بتغيير الحالة. حدّث الصفحة وحاول مرة أخرى.",
              },
              400,
            );
          }

          // A courier assigned with no stage named is the "assigned" step.
          const stage =
            body.fulfillment_status ?? (body.assigned_to !== undefined ? "ASSIGNED" : undefined);
          if (!stage) {
            return json(
              {
                error: "An order's status follows its stage: send the stage. Reload the page.",
                error_ar: "حالة الطلب تتبع مرحلته: أرسل المرحلة. حدّث الصفحة.",
              },
              400,
            );
          }

          const { userSupabaseClient } = await import("@/integrations/supabase/auth-middleware");
          const db = await userSupabaseClient(token);
          if (!db) return json({ error: "Server is not configured" }, 500);

          const options: { [key: string]: Json } = {};
          if (body.assigned_to !== undefined) options.courier_id = body.assigned_to;
          if (body.delivery_notes !== undefined) options.delivery_notes = body.delivery_notes;
          if (body.admin_override) options.override = true;

          const { data, error } = await db.rpc("set_order_stage", {
            p_order_id: body.id,
            p_stage: stage,
            p_options: options,
          });
          if (error) {
            const refused = /NOT_AUTHORIZED|ORDER_NOT_FOUND/.test(error.message ?? "");
            return json(
              {
                error: friendlyError(error, { lang: "en" }),
                error_ar: friendlyError(error, { lang: "ar" }),
              },
              refused ? 403 : 400,
            );
          }

          return json(
            { success: true, message: "Order status updated successfully", order: data },
            200,
          );
        } catch {
          return json({ error: "An unexpected error occurred" }, 500);
        }
      },
    },
  },
});

import { apiStatusStage, stageProblemOf } from "@/lib/order-stage-rules";
import { friendlyError } from "@/lib/friendly-error";

type Rpc = {
  rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ error: unknown }>;
  from: (table: string) => any;
};

export type ApiStageMove =
  | { ok: true; stage: string; updated: Record<string, unknown> | null }
  | { ok: false; code: string; message: string; status: number; details: unknown };

/**
 * `PATCH /api/v1/orders/:id/status` for the store's API key: the status word is a stage
 * (`apiStatusStage`), moved by the database's own rules through `set_order_stage` as the store's
 * staff, never an admin (no override, no reopening), on an order of that store only. The API once
 * wrote any word into `status` with the service role, past every rule.
 */
export async function moveOrderStageForApi(
  db: Rpc,
  brandId: string,
  orderId: string,
  status: unknown,
): Promise<ApiStageMove> {
  const stage = apiStatusStage(status);
  if (!stage) {
    return {
      ok: false,
      code: "validation_error",
      message:
        "Unknown 'status'. Use pending, confirmed, packing, ready_for_pickup, shipped, out_for_delivery, delivered or cancelled.",
      status: 400,
      details: null,
    };
  }
  const { error } = await db.rpc("set_order_stage", {
    p_order_id: orderId,
    p_stage: stage,
    p_options: { brand_id: brandId },
  });
  if (error) {
    const missing = /ORDER_NOT_FOUND/.test(String((error as { message?: unknown }).message ?? ""));
    return missing
      ? { ok: false, code: "not_found", message: "Order not found.", status: 404, details: null }
      : {
          ok: false,
          code: "invalid_transition",
          message: friendlyError(error, { lang: "en" }),
          status: 409,
          details: { code: stageProblemOf(error) },
        };
  }
  const { data } = await db
    .from("orders")
    .select()
    .eq("id", orderId)
    .eq("brand_id", brandId)
    .single();
  return { ok: true, stage, updated: data ?? null };
}

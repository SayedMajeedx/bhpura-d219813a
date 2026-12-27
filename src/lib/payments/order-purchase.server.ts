import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { orderChargePlan } from "./booking-deposit.server";
import { upfrontOf } from "./charge-plan";
import { isCardPurchase, isClosedPurchase } from "./purchase-eligibility";

/** COD and manual transfers are order-placement conversions; cards wait for their upfront tender. */
export async function orderPurchaseEligible(
  admin: SupabaseClient<Database>,
  order: {
    id: string;
    brand_id: string;
    total: number | null;
    gift_card_paid?: number | null;
    advance_paid?: number | null;
    payment_method?: string | null;
    payment_status?: string | null;
    status?: string | null;
  },
): Promise<boolean> {
  if (isClosedPurchase(order.status)) return false;
  if (!isCardPurchase(order.payment_method)) return true;
  if (["paid", "captured", "success"].includes(String(order.payment_status ?? "").toLowerCase()))
    return true;
  try {
    const plan = await orderChargePlan(admin, order, order.brand_id);
    const collected = Number(order.advance_paid ?? 0);
    const required = upfrontOf(plan);
    return (
      ["partially_paid", "partial"].includes(String(order.payment_status ?? "").toLowerCase()) &&
      Number.isFinite(collected) &&
      required > 0 &&
      collected >= required - 0.001
    );
  } catch {
    return false;
  }
}

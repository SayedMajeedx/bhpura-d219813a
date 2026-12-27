-- Only the current order entry point is a browser RPC. SECURITY DEFINER wrappers
-- can still invoke their private implementations.
REVOKE EXECUTE ON FUNCTION public.place_storefront_order(text,jsonb,jsonb,text,text,text,uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.place_storefront_order(text,jsonb,jsonb,text,text,text,uuid,text,text,text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.place_storefront_order(text,jsonb,jsonb,text,text,text,uuid,text,text,text,uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.place_storefront_order_core(text,jsonb,jsonb,text,text,text,uuid,text,text,text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.place_storefront_order_internal_20260710(text,jsonb,jsonb,text,text,text,uuid) FROM PUBLIC, anon, authenticated;

-- A gift-card part payment cannot be overwritten by a failed gateway attempt.
-- Keep the terminal reference so the scheduler does not repeatedly scan it.
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS tap_terminal_failure_reference text;

CREATE OR REPLACE FUNCTION public.list_tap_reconciliation_candidates(p_cutoff timestamptz, p_limit integer)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT coalesce(jsonb_agg(to_jsonb(candidate)), '[]'::jsonb)
  FROM (
    SELECT id, brand_id, payment_gateway_reference, total, currency, gift_card_paid
    FROM public.orders
    WHERE lower(coalesce(payment_method,'')) IN ('card','tap','creimax','credit','credit_card','debit_card','apple_pay','google_pay')
      AND payment_gateway_reference IS NOT NULL
      AND tap_terminal_failure_reference IS DISTINCT FROM payment_gateway_reference
      AND created_at < p_cutoff
      AND lower(coalesce(status,'')) NOT IN ('cancelled','canceled','returned','refunded','deleted')
      AND (
        lower(coalesce(payment_status,'')) = 'unpaid'
        OR (lower(coalesce(payment_status,'')) IN ('partially_paid','partial') AND gift_card_paid > 0
          AND coalesce(advance_paid,0) <= gift_card_paid AND lower(coalesce(status,'')) IN ('pending','pending_payment','pending_confirmation'))
      )
    ORDER BY created_at, id
    LIMIT greatest(0,least(coalesce(p_limit,50),50))
  ) candidate;
$function$;
REVOKE ALL ON FUNCTION public.list_tap_reconciliation_candidates(timestamptz,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_tap_reconciliation_candidates(timestamptz,integer) TO service_role;

-- Independently verify the current charge plan under the row lock. Deposits,
-- advance rules and gift-card tender must use the same amount as charge creation.
CREATE OR REPLACE FUNCTION public.reconcile_verified_tap_order(
  p_order_id uuid,
  p_brand_id uuid,
  p_charge_id text,
  p_verified_status text,
  p_verified_amount numeric DEFAULT NULL,
  p_verified_currency text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  o public.orders%ROWTYPE;
  v_status text := upper(trim(coalesce(p_verified_status, '')));
  v_upfront numeric;
  v_gift numeric;
  v_expected numeric;
  v_deposit boolean;
BEGIN
  IF v_status NOT IN ('CAPTURED','SUCCESS','ABANDONED','CANCELLED','DECLINED','FAILED','RESTRICTED','TIMEDOUT','VOID') THEN
    RETURN false;
  END IF;
  SELECT * INTO o FROM public.orders WHERE id = p_order_id AND brand_id = p_brand_id FOR UPDATE;
  IF NOT FOUND OR p_charge_id IS NULL OR o.payment_gateway_reference IS DISTINCT FROM p_charge_id
    OR lower(coalesce(o.payment_method,'')) NOT IN ('card','tap','creimax','credit','credit_card','debit_card','apple_pay','google_pay')
    OR lower(coalesce(o.status,'')) IN ('cancelled','canceled','returned','refunded','deleted')
    OR lower(coalesce(o.payment_status,'')) NOT IN ('unpaid','partially_paid','partial','failed','declined') THEN
    RETURN false;
  END IF;
  v_upfront := public.order_advance_due(o.id);
  IF coalesce(v_upfront, 0) <= 0 THEN
    SELECT deposit_amount INTO v_upfront FROM public.bookings WHERE order_id = o.id AND brand_id = o.brand_id;
  END IF;
  v_deposit := coalesce(v_upfront > 0 AND v_upfront < o.total - 0.001, false);
  IF NOT v_deposit THEN v_upfront := o.total; END IF;
  v_gift := CASE WHEN coalesce(o.gift_card_paid,0) > 0.001 THEN o.gift_card_paid ELSE 0 END;
  v_expected := greatest(0, round(v_upfront - v_gift, 3));
  IF v_expected <= 0.001 OR (v_deposit AND lower(coalesce(o.payment_status,'')) IN ('partial','partially_paid')
      AND (v_gift = 0 OR coalesce(o.advance_paid,0) >= v_upfront - 0.001)) THEN
    RETURN false;
  END IF;

  IF v_status IN ('CAPTURED','SUCCESS') THEN
    IF p_verified_amount IS NULL OR p_verified_currency IS NULL
      OR abs(v_expected - p_verified_amount) > 0.001
      OR upper(coalesce(o.currency,'BHD')) <> upper(trim(p_verified_currency)) THEN
      RETURN false;
    END IF;
    UPDATE public.orders SET
      payment_status = CASE WHEN v_deposit THEN 'partially_paid' ELSE 'paid' END,
      tap_terminal_failure_reference = NULL,
      advance_paid = CASE WHEN v_deposit THEN greatest(coalesce(advance_paid,0), round(v_expected + v_gift,3)) ELSE advance_paid END,
      status = CASE WHEN lower(coalesce(status,'')) IN ('','pending','pending_payment','pending_confirmation') THEN 'confirmed' ELSE status END
    WHERE id = o.id AND brand_id = o.brand_id;
  ELSE
    -- Preserve the money already collected by a gift card.
    IF o.tap_terminal_failure_reference IS NOT DISTINCT FROM p_charge_id THEN RETURN false; END IF;
    IF lower(coalesce(o.payment_status,'')) NOT IN ('unpaid','partial','partially_paid') THEN RETURN false; END IF;
    UPDATE public.orders SET
      tap_terminal_failure_reference = p_charge_id,
      payment_status = CASE WHEN lower(coalesce(o.payment_status,'')) IN ('partial','partially_paid') THEN o.payment_status
        WHEN v_status = 'DECLINED' THEN 'declined' ELSE 'failed' END
    WHERE id = o.id AND brand_id = o.brand_id;
  END IF;
  RETURN true;
END;
$function$;
REVOKE ALL ON FUNCTION public.reconcile_verified_tap_order(uuid,uuid,text,text,numeric,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reconcile_verified_tap_order(uuid,uuid,text,text,numeric,text) TO service_role;

-- Retain the older service signature for compatibility, but it cannot mark a
-- successful payment without amount and currency verification.
CREATE OR REPLACE FUNCTION public.reconcile_verified_tap_order(
  p_order_id uuid, p_brand_id uuid, p_charge_id text, p_verified_status text
)
RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT public.reconcile_verified_tap_order(p_order_id,p_brand_id,p_charge_id,p_verified_status,NULL::numeric,NULL::text);
$function$;
REVOKE ALL ON FUNCTION public.reconcile_verified_tap_order(uuid,uuid,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reconcile_verified_tap_order(uuid,uuid,text,text) TO service_role;

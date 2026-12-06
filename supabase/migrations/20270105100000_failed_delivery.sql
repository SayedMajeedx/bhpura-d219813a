-- When a delivery goes wrong, and the three gaps left by step 1 (step 2 of the order status review
-- of 2026-12-06).
--
-- 1. A delivery that could not be made is recorded. The stage DELIVERY_FAILED was allowed by the
--    table and the orders list offered "Resolve issue" on it, but nothing could set it: a courier
--    had only "picked up" and "delivered", so "the customer was not home", "wrong address" or
--    "refused to pay on delivery" left the order out for delivery with nothing said.
--    `record_failed_delivery(order, reason, note)` is that step, for the order's courier or its
--    store's order staff, on a delivery that is on its way (SHIPPED or OUT_FOR_DELIVERY): it keeps
--    each attempt in `order_delivery_attempts` (who had it, the reason, a note; written only here)
--    and in the order's activity, and moves the stage to DELIVERY_FAILED. The status stays as it
--    was (the parcel is still out of the store, its stock held). From there `set_order_stage`
--    already takes every way on: the courier goes out again (OUT_FOR_DELIVERY), staff send it with
--    a courier again (ASSIGNED), take it back to the store (NEEDS_PACKING) or cancel it.
--
-- 2. The store's public API set an order's `status` to any word with the service role, past every
--    rule. `set_order_stage` now takes the service role as the store's staff (never an admin, so
--    no override and no reopening), only on an order of the store named in `options.brand_id`;
--    the API maps its status words to stages and calls it.
--
-- 3. `courier_complete_delivery` completed a cancelled order (and marked it paid with what was
--    "collected"). It now refuses one (ORDER_CANCELLED). Redefined from the live function with
--    that one check added and `status` read with the row.
--
-- Tested in a real Postgres by tests/order-failed-delivery-migration.test.ts.

CREATE OR REPLACE FUNCTION public.set_order_stage(
  p_order_id uuid,
  p_stage text,
  p_options jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_order public.orders%ROWTYPE;
  v_options jsonb := COALESCE(p_options, '{}'::jsonb);
  v_target text := upper(btrim(COALESCE(p_stage, '')));
  v_current text;
  v_status text;
  v_kind text;
  v_method text;
  v_payment text;
  v_staff boolean := false;
  v_admin boolean := false;
  v_courier boolean := false;
  v_closed text;          -- 'handed_over' | 'cancelled' | NULL
  v_reason text := NULLIF(btrim(COALESCE(v_options->>'reason', '')), '');
  v_override boolean := COALESCE((v_options->>'override')::boolean, false);
  v_upfront numeric;
  v_deposit numeric;
  v_new_status text;
  v_courier_change boolean := v_options ? 'courier_id';
  v_courier_id uuid;
  -- The store's own server (its public API key, read and checked by the server): staff, never
  -- an admin, and only on an order of the store it names.
  v_service boolean := v_uid IS NULL AND COALESCE(auth.role(), '') = 'service_role';
BEGIN
  IF v_uid IS NULL AND NOT v_service THEN
    RAISE EXCEPTION 'NOT_AUTHORIZED' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ORDER_NOT_FOUND' USING ERRCODE = 'P0001';
  END IF;

  -- Who is asking.
  IF v_service THEN
    IF NULLIF(v_options->>'brand_id', '') IS NULL
       OR (v_options->>'brand_id')::uuid IS DISTINCT FROM v_order.brand_id THEN
      RAISE EXCEPTION 'ORDER_NOT_FOUND' USING ERRCODE = 'P0001';
    END IF;
    v_staff := true;
  ELSIF public.can_access_brand(v_order.brand_id) THEN
    v_admin := COALESCE(public.is_admin(), false);
    v_staff := v_admin OR COALESCE(public.has_permission('manage_orders'), false);
  END IF;
  IF NOT v_staff AND v_uid IS NOT NULL AND v_order.assigned_to = v_uid THEN
    v_courier := EXISTS (
      SELECT 1 FROM public.profiles p WHERE p.id = v_uid AND lower(COALESCE(p.role, '')) = 'courier'
    );
  END IF;
  IF NOT v_staff AND NOT v_courier THEN
    RAISE EXCEPTION 'NOT_AUTHORIZED' USING ERRCODE = 'P0001';
  END IF;

  -- The stage asked for, in the stored spelling.
  IF v_target IN ('DELIVERED', 'PICKED_UP') THEN
    v_target := 'COMPLETED';
  END IF;
  IF v_target = 'CANCELED' THEN
    v_target := 'CANCELLED';
  END IF;
  IF public.order_stage_status(v_target, NULL, NULL, 0) IS NULL THEN
    RAISE EXCEPTION 'UNKNOWN_STAGE: %', p_stage USING ERRCODE = 'P0001';
  END IF;

  v_kind := lower(COALESCE(NULLIF(btrim(v_order.fulfillment_method), ''), 'delivery'));
  v_current := upper(COALESCE(NULLIF(btrim(v_order.fulfillment_status), ''), 'ON_HOLD'));
  v_status := lower(COALESCE(v_order.status, ''));
  v_method := lower(btrim(COALESCE(v_order.payment_method, '')));
  v_payment := lower(COALESCE(v_order.payment_status, ''));

  -- A courier only marks the parcel picked up and on its way.
  IF v_courier AND (v_target NOT IN ('SHIPPED', 'OUT_FOR_DELIVERY') OR v_courier_change
                    OR v_options ? 'override' OR v_reason IS NOT NULL) THEN
    RAISE EXCEPTION 'NOT_AUTHORIZED' USING ERRCODE = 'P0001';
  END IF;

  -- The stages of the order's kind.
  IF NOT (
    v_target IN ('ON_HOLD', 'NEEDS_PACKING', 'COMPLETED', 'CANCELLED')
    OR (v_kind = 'delivery' AND v_target IN (
      'PACKING', 'SENT_TO_TAILOR', 'RECEIVED_FROM_TAILOR', 'ASSIGNED', 'SHIPPED',
      'OUT_FOR_DELIVERY', 'READY_FOR_DELIVERY'))
    OR (v_kind = 'pickup' AND v_target IN (
      'PACKING', 'SENT_TO_TAILOR', 'RECEIVED_FROM_TAILOR', 'READY_FOR_PICKUP'))
  ) THEN
    RAISE EXCEPTION 'STAGE_NOT_FOR_ORDER: % on a % order', v_target, v_kind USING ERRCODE = 'P0001';
  END IF;

  IF v_courier_change AND v_kind <> 'delivery' THEN
    RAISE EXCEPTION 'COURIER_ONLY_FOR_DELIVERY' USING ERRCODE = 'P0001';
  END IF;

  -- A closed order stays closed, unless an admin reopens it with a reason.
  v_closed := CASE
    WHEN v_current = 'CANCELLED' OR v_status IN ('cancelled', 'canceled', 'refunded', 'voided', 'failed')
      THEN 'cancelled'
    WHEN v_current IN ('COMPLETED', 'DELIVERED', 'PICKED_UP', 'RETURNED') OR v_status IN ('completed', 'delivered', 'picked_up', 'returned')
      THEN 'handed_over'
  END;

  IF v_closed IS NOT NULL THEN
    IF (v_closed = 'cancelled' AND v_target = 'CANCELLED')
       OR (v_closed = 'handed_over' AND v_target = 'COMPLETED') THEN
      -- Already there: only a courier or a note may change.
      NULL;
    ELSIF v_closed = 'handed_over' AND v_target = 'CANCELLED' THEN
      RAISE EXCEPTION 'ORDER_HANDED_OVER: a handed-over order is returned, not cancelled' USING ERRCODE = 'P0001';
    ELSIF v_closed = 'cancelled' AND v_target <> 'ON_HOLD' THEN
      RAISE EXCEPTION 'REOPEN_ON_HOLD: a cancelled order reopens on hold' USING ERRCODE = 'P0001';
    ELSIF NOT v_admin THEN
      RAISE EXCEPTION 'ORDER_CLOSED: only an admin reopens a closed order' USING ERRCODE = 'P0001';
    ELSIF v_reason IS NULL OR char_length(v_reason) < 3 THEN
      RAISE EXCEPTION 'REASON_REQUIRED: say why the order is reopened' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  -- Payment: what a card or a transfer owes up front is in before the order is prepared or sent.
  IF v_target IN ('NEEDS_PACKING', 'PACKING', 'READY_FOR_PICKUP', 'ASSIGNED', 'SHIPPED',
                  'OUT_FOR_DELIVERY', 'READY_FOR_DELIVERY')
     AND v_target <> v_current
     AND v_method IN ('benefit', 'benefitpay', 'benefit_pay', 'bank_transfer', 'card', 'tap',
                      'creimax', 'credit', 'credit_card', 'debit_card', 'apple_pay', 'google_pay')
     AND v_payment NOT IN ('paid')
     AND NOT (v_override AND v_admin) THEN
    IF v_payment IN ('partially_paid', 'partial') THEN
      v_upfront := NULLIF(public.order_advance_due(v_order.id), 0);
      IF v_upfront IS NULL THEN
        SELECT b.deposit_amount INTO v_deposit
          FROM public.bookings b WHERE b.order_id = v_order.id AND b.brand_id = v_order.brand_id
          LIMIT 1;
        v_upfront := CASE WHEN COALESCE(v_deposit, 0) > 0 AND v_deposit < v_order.total - 0.001
                          THEN v_deposit ELSE v_order.total END;
      END IF;
      IF COALESCE(v_order.advance_paid, 0) < v_upfront - 0.001 THEN
        RAISE EXCEPTION 'ORDER_UNPAID: partially_paid' USING ERRCODE = 'P0001';
      END IF;
    ELSE
      RAISE EXCEPTION 'ORDER_UNPAID: unpaid' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  IF v_courier_change THEN
    v_courier_id := NULLIF(v_options->>'courier_id', '')::uuid;
    IF v_courier_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.profiles p
       WHERE p.id = v_courier_id AND p.brand_id = v_order.brand_id
    ) THEN
      RAISE EXCEPTION 'COURIER_NOT_IN_STORE' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  v_new_status := CASE
    WHEN v_target = v_current AND v_closed IS NULL AND v_status <> '' THEN v_order.status
    WHEN v_target = 'COMPLETED' AND v_closed = 'handed_over' THEN v_order.status
    WHEN v_target = 'CANCELLED' AND v_closed = 'cancelled' THEN v_order.status
    ELSE public.order_stage_status(v_target, v_order.status, v_order.payment_status, v_order.advance_paid)
  END;

  UPDATE public.orders o
     SET fulfillment_status = v_target,
         status = v_new_status,
         delivered_at = CASE WHEN v_target = 'COMPLETED' THEN COALESCE(o.delivered_at, now()) ELSE o.delivered_at END,
         assigned_to = CASE WHEN v_courier_change THEN v_courier_id ELSE o.assigned_to END,
         delivery_notes = CASE WHEN v_options ? 'delivery_notes'
                               THEN NULLIF(v_options->>'delivery_notes', '')
                               ELSE o.delivery_notes END,
         updated_at = now()
   WHERE o.id = v_order.id;

  IF v_closed IS NOT NULL AND v_reason IS NOT NULL
     AND NOT ((v_closed = 'cancelled' AND v_target = 'CANCELLED')
              OR (v_closed = 'handed_over' AND v_target = 'COMPLETED')) THEN
    INSERT INTO public.activity_logs (user_id, brand_id, order_id, action, message_en, message_ar, metadata)
    VALUES (
      v_uid, v_order.brand_id, v_order.id, 'order_reopened',
      'Order reopened: ' || v_reason,
      'إعادة فتح الطلب: ' || v_reason,
      jsonb_build_object('from', v_current, 'to', v_target, 'reason', v_reason)
    );
  END IF;

  RETURN jsonb_build_object(
    'order_id', v_order.id,
    'fulfillment_status', v_target,
    'status', v_new_status,
    'changed', v_target IS DISTINCT FROM v_current OR v_new_status IS DISTINCT FROM v_order.status
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.set_order_stage(uuid, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_order_stage(uuid, text, jsonb) TO authenticated, service_role;

-- Each delivery that could not be made.
CREATE TABLE IF NOT EXISTS public.order_delivery_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  courier_id uuid,
  recorded_by uuid,
  reason text NOT NULL
    CONSTRAINT order_delivery_attempts_reason
    CHECK (reason IN ('not_home', 'wrong_address', 'refused', 'postponed', 'other')),
  note text CONSTRAINT order_delivery_attempts_note CHECK (note IS NULL OR char_length(note) <= 500),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS order_delivery_attempts_order_idx
  ON public.order_delivery_attempts (order_id, created_at DESC);

ALTER TABLE public.order_delivery_attempts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS order_delivery_attempts_read ON public.order_delivery_attempts;
CREATE POLICY order_delivery_attempts_read ON public.order_delivery_attempts
  FOR SELECT TO authenticated
  USING (
    (SELECT is_super_admin())
    OR brand_id = (SELECT staff_brand_id())
    OR courier_id = (SELECT auth.uid())
  );

REVOKE ALL ON public.order_delivery_attempts FROM anon, authenticated;
GRANT SELECT ON public.order_delivery_attempts TO authenticated;
GRANT ALL ON public.order_delivery_attempts TO service_role;

CREATE OR REPLACE FUNCTION public.record_failed_delivery(
  p_order_id uuid,
  p_reason text,
  p_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_order public.orders%ROWTYPE;
  v_reason text := lower(btrim(COALESCE(p_reason, '')));
  v_note text := NULLIF(btrim(COALESCE(p_note, '')), '');
  v_staff boolean := false;
  v_courier boolean := false;
  v_stage text;
  v_attempts integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'NOT_AUTHORIZED' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ORDER_NOT_FOUND' USING ERRCODE = 'P0001';
  END IF;

  IF public.can_access_brand(v_order.brand_id) THEN
    v_staff := COALESCE(public.is_admin(), false)
               OR COALESCE(public.has_permission('manage_orders'), false);
  END IF;
  IF NOT v_staff AND v_order.assigned_to = v_uid THEN
    v_courier := EXISTS (
      SELECT 1 FROM public.profiles p WHERE p.id = v_uid AND lower(COALESCE(p.role, '')) = 'courier'
    );
  END IF;
  IF NOT v_staff AND NOT v_courier THEN
    RAISE EXCEPTION 'NOT_AUTHORIZED' USING ERRCODE = 'P0001';
  END IF;

  IF lower(COALESCE(NULLIF(btrim(v_order.fulfillment_method), ''), 'delivery')) <> 'delivery' THEN
    RAISE EXCEPTION 'STAGE_NOT_FOR_ORDER: only a delivery fails at the door' USING ERRCODE = 'P0001';
  END IF;

  v_stage := upper(COALESCE(v_order.fulfillment_status, ''));
  IF v_stage NOT IN ('SHIPPED', 'OUT_FOR_DELIVERY')
     OR lower(COALESCE(v_order.status, '')) IN ('cancelled', 'canceled', 'refunded', 'voided', 'failed',
                                               'completed', 'delivered', 'picked_up', 'returned') THEN
    RAISE EXCEPTION 'NOT_OUT_FOR_DELIVERY' USING ERRCODE = 'P0001';
  END IF;

  IF v_reason NOT IN ('not_home', 'wrong_address', 'refused', 'postponed', 'other') THEN
    RAISE EXCEPTION 'INVALID_REASON' USING ERRCODE = 'P0001';
  END IF;
  IF v_reason = 'other' AND v_note IS NULL THEN
    RAISE EXCEPTION 'NOTE_REQUIRED' USING ERRCODE = 'P0001';
  END IF;
  IF v_note IS NOT NULL AND char_length(v_note) > 500 THEN
    v_note := left(v_note, 500);
  END IF;

  INSERT INTO public.order_delivery_attempts (brand_id, order_id, courier_id, recorded_by, reason, note)
  VALUES (v_order.brand_id, v_order.id, v_order.assigned_to, v_uid, v_reason, v_note);

  SELECT count(*)::integer INTO v_attempts
    FROM public.order_delivery_attempts WHERE order_id = v_order.id;

  UPDATE public.orders
     SET fulfillment_status = 'DELIVERY_FAILED', updated_at = now()
   WHERE id = v_order.id;

  INSERT INTO public.activity_logs (user_id, brand_id, order_id, action, message_en, message_ar, metadata)
  VALUES (
    v_uid, v_order.brand_id, v_order.id, 'delivery_failed',
    'Delivery could not be made (' || v_reason || ')' || COALESCE(': ' || v_note, ''),
    'تعذّر التوصيل (' || v_reason || ')' || COALESCE(': ' || v_note, ''),
    jsonb_build_object('reason', v_reason, 'note', v_note, 'attempt', v_attempts,
                       'courier_id', v_order.assigned_to)
  );

  RETURN jsonb_build_object(
    'order_id', v_order.id,
    'fulfillment_status', 'DELIVERY_FAILED',
    'attempt', v_attempts,
    'reason', v_reason
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.record_failed_delivery(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_failed_delivery(uuid, text, text) TO authenticated, service_role;

-- A cancelled order is never handed over.
CREATE OR REPLACE FUNCTION public.courier_complete_delivery(p_order_id uuid, p_collected_amount numeric DEFAULT 0, p_notes text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_order RECORD;
  v_user_id UUID;
  v_new_paid_amount NUMERIC;
  v_new_payment_status TEXT;
  v_updated_notes TEXT;
  v_courier_name TEXT;
BEGIN
  IF p_collected_amount < 0 THEN
    RAISE EXCEPTION 'Collected amount cannot be negative';
  END IF;

  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT id, brand_id, total, COALESCE(advance_paid, 0) AS current_paid, payment_status,
         fulfillment_status, assigned_to, delivery_notes, status
  INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;

  IF v_order.assigned_to IS DISTINCT FROM v_user_id
     AND NOT public.can_access_brand(v_order.brand_id) THEN
    RAISE EXCEPTION 'Not authorized to complete delivery for this order';
  END IF;

  IF upper(COALESCE(v_order.fulfillment_status, '')) = 'COMPLETED' THEN
    RAISE EXCEPTION 'DELIVERY_ALREADY_COMPLETED';
  END IF;

  -- A cancelled order is not handed over (migration 20270105100000): it once came back
  -- completed and paid.
  IF upper(COALESCE(v_order.fulfillment_status, '')) = 'CANCELLED'
     OR lower(COALESCE(v_order.status, '')) IN ('cancelled', 'canceled', 'refunded', 'voided', 'failed') THEN
    RAISE EXCEPTION 'ORDER_CANCELLED' USING ERRCODE = 'P0001';
  END IF;

  v_new_paid_amount := COALESCE(v_order.current_paid, 0) + COALESCE(p_collected_amount, 0);

  IF v_new_paid_amount >= v_order.total THEN
    v_new_payment_status := 'paid';
  ELSIF v_new_paid_amount > 0 THEN
    v_new_payment_status := 'partially_paid';
  ELSE
    v_new_payment_status := COALESCE(v_order.payment_status, 'unpaid');
  END IF;

  SELECT COALESCE(full_name, email, 'Courier') INTO v_courier_name
  FROM public.profiles
  WHERE id = v_user_id;

  IF p_notes IS NOT NULL AND trim(p_notes) <> '' THEN
    v_updated_notes := COALESCE(v_order.delivery_notes || E'\n', '') ||
      '[' || TO_CHAR(NOW(), 'YYYY-MM-DD HH24:MI') || ' - ' || v_courier_name || ']: ' || trim(p_notes);
  ELSE
    v_updated_notes := v_order.delivery_notes;
  END IF;

  UPDATE public.orders
  SET
    advance_paid = v_new_paid_amount,
    cod_collected_amount = COALESCE(p_collected_amount, 0),
    cod_collected_at = NOW(),
    cod_collected_by = v_user_id,
    payment_status = v_new_payment_status,
    status = 'completed',
    fulfillment_status = 'COMPLETED',
    delivery_notes = v_updated_notes,
    delivered_at = NOW(),
    updated_at = NOW()
  WHERE id = p_order_id;

  RETURN jsonb_build_object(
    'success', true,
    'order_id', p_order_id,
    'paid_amount', v_new_paid_amount,
    'payment_status', v_new_payment_status,
    'fulfillment_status', 'COMPLETED'
  );
END;
$function$;

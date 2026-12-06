-- One way to move an order's stage, held by the database (step 1 of the order status review of
-- 2026-12-06).
--
-- An order carries two state columns: `fulfillment_status`, the stage the screens move, and
-- `status`, what the database reads (the stock engine, the reports, loyalty, a booking that
-- follows its order). Until now every button wrote both by hand, eight places with their own
-- payloads, some through `/api/orders/status` (which checked payment) and some straight to the
-- table (which did not). So the two columns disagreed by which button was pressed:
--   * "On hold" wrote `status = 'pending'`, which the reports read as not sold: a paid order on
--     hold left the sales and the dashboard;
--   * a cash-on-delivery delivery kept `status = 'pending'` through courier and shipping, so it
--     was counted only once delivered, where a cash pickup counted from the moment it was packed;
--   * the order page's stage menu and its "pack and ship" wrote straight to the table, so the
--     "an unpaid order is not packed or shipped" check never ran there;
--   * any stage could follow any other: a cancelled order could be marked completed with nothing
--     paid, and a courier could write any stage, Cancelled included, which left its stock held.
--
-- `set_order_stage(order, stage, options)` is now the only way a person moves a stage:
--   * who: the store's staff with `manage_orders` (or an admin), or the courier the order is
--     assigned to, who may only mark it picked up and on the way;
--   * which stages: those of the order's kind (a delivery is shipped, a pickup made ready, a
--     digital order or an appointment only completed), the workshop's for a delivery or pickup;
--   * a closed order stays closed: a completed or cancelled order is reopened only by an admin
--     with a reason (kept in the order's activity), a completed order is never cancelled (that is
--     a return), and a cancelled one reopens on hold;
--   * payment: an order paid by card or transfer is not prepared, packed, made ready or shipped
--     before what it owes up front arrives (all of it, or its advance or booking deposit), unless
--     an admin overrides; cash, an unset method and the workshop are not held;
--   * `status` follows the stage by one mapping, so every stage reads the same in the reports:
--     on hold keeps a placed order counted (a draft stays a draft, an unconfirmed order pending).
-- Options (jsonb): `courier_id` (present = assign, null = unassign; deliveries only, staff only),
-- `delivery_notes`, `override` (admins only), `reason` (needed to reopen).
--
-- The guard `aa_orders_stage_guard` refuses a stage or status written to the table by a person
-- through the API (roles `authenticated`, `anon`). The server's own work (the service role, and
-- SECURITY DEFINER functions such as payment approval, delivery completion, the workshop send)
-- runs as another role and is not held. Named to run before every other BEFORE UPDATE trigger,
-- so it reads what the person wrote, not what the payment sync adds after.
--
-- Twin: `stageMoveProblem` in src/lib/order-stage-rules.ts (the stage menu's choices), run against
-- this function by tests/order-stage-function-migration.test.ts.

CREATE OR REPLACE FUNCTION public.order_stage_status(
  p_stage text,
  p_current_status text,
  p_payment_status text,
  p_advance_paid numeric
)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $function$
  SELECT CASE upper(p_stage)
    WHEN 'ON_HOLD' THEN
      CASE
        WHEN lower(COALESCE(p_current_status, '')) IN ('draft', 'pending', 'pending_verification')
          THEN lower(p_current_status)
        WHEN lower(COALESCE(p_current_status, '')) IN ('cancelled', 'canceled', 'refunded', 'voided', 'failed', '')
             AND lower(COALESCE(p_payment_status, '')) NOT IN ('paid', 'partially_paid', 'partial')
             AND COALESCE(p_advance_paid, 0) <= 0
          THEN 'pending'
        ELSE 'confirmed'
      END
    WHEN 'NEEDS_PACKING' THEN 'confirmed'
    WHEN 'ASSIGNED' THEN 'confirmed'
    WHEN 'PACKING' THEN 'packing'
    WHEN 'SENT_TO_TAILOR' THEN 'sent_to_tailor'
    WHEN 'RECEIVED_FROM_TAILOR' THEN 'received_from_tailor'
    WHEN 'READY_FOR_PICKUP' THEN 'ready_for_pickup'
    WHEN 'SHIPPED' THEN 'shipped'
    WHEN 'OUT_FOR_DELIVERY' THEN 'shipped'
    WHEN 'READY_FOR_DELIVERY' THEN 'shipped'
    WHEN 'COMPLETED' THEN 'completed'
    WHEN 'CANCELLED' THEN 'cancelled'
    ELSE NULL
  END;
$function$;

REVOKE ALL ON FUNCTION public.order_stage_status(text, text, text, numeric) FROM PUBLIC, anon, authenticated;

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
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'NOT_AUTHORIZED' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ORDER_NOT_FOUND' USING ERRCODE = 'P0001';
  END IF;

  -- Who is asking.
  IF public.can_access_brand(v_order.brand_id) THEN
    v_admin := COALESCE(public.is_admin(), false);
    v_staff := v_admin OR COALESCE(public.has_permission('manage_orders'), false);
  END IF;
  IF NOT v_staff AND v_order.assigned_to = v_uid THEN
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

-- A person writes an order's stage or status only through set_order_stage.
CREATE OR REPLACE FUNCTION public.orders_stage_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;
  IF NEW.status IS NOT DISTINCT FROM OLD.status
     AND NEW.fulfillment_status IS NOT DISTINCT FROM OLD.fulfillment_status THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'ORDER_STAGE_THROUGH_FUNCTION: an order''s stage is changed by set_order_stage'
    USING ERRCODE = 'P0001';
END;
$function$;

REVOKE ALL ON FUNCTION public.orders_stage_guard() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS aa_orders_stage_guard ON public.orders;
CREATE TRIGGER aa_orders_stage_guard
  BEFORE UPDATE OF status, fulfillment_status ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.orders_stage_guard();

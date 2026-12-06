-- The money given back on a cancelled order (step 2b of the order status review of 2026-12-06).
--
-- Cancelling an order released its stock, its made-to-order places, its loyalty points and the
-- gift cards that paid it, but recorded nothing of the money the customer had paid by card,
-- BenefitPay, transfer or cash: the order stayed "Paid", with no amount, no method and nothing sent
-- back through Tap, so nobody could tell whether the customer had been refunded.
--
-- `order_refunds` keeps each refund of an order: the amount (in the order's currency), how it was
-- given back (cash, BenefitPay, bank transfer, the card machine, Tap, or another way), its
-- reference and note, who and when. It is read by the store's staff and written only by:
--   * `record_order_refund(order, amount, method, reference, note, request_id)`: a refund the store
--     gave back itself (cash, BenefitPay, transfer, the card machine), recorded at once;
--   * `begin_order_tap_refund(order, amount, note, request_id)` and, from the server,
--     `finish_order_tap_refund(refund, ok, tap id, tap status, failure)`: a refund to the card that
--     paid, sent to Tap by the server (src/lib/order-refund.functions.ts). The row waits as
--     `pending` while Tap is asked (so a second press cannot refund the same money twice), becomes
--     `recorded` when Tap accepts it and `failed`, counting for nothing, when it does not; one
--     left pending (Tap could not be reached) is settled by an admin who checked the Tap dashboard
--     (`resolve_pending_order_refund`).
-- Both are for order staff (`manage_orders`, or an admin), on a cancelled order only (a handed-over
-- order's money goes back through its return), never more than was collected
-- (`advance_paid`, which already leaves out what gift cards paid: a cancellation gives that back
-- to the cards) less what was refunded or is being refunded; one request id writes once.
--
-- `orders.refunded_amount` is the sum of the recorded refunds, written by the database alone
-- (`orders_refund_guard`), and an order refunded in full reads `payment_status = 'refunded'`.
--
-- Tested in a real Postgres by tests/order-refunds-migration.test.ts.

ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS refunded_amount numeric(12, 3) NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.order_refunds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  amount numeric(12, 3) NOT NULL CONSTRAINT order_refunds_amount_positive CHECK (amount > 0),
  currency text,
  method text NOT NULL CONSTRAINT order_refunds_method
    CHECK (method IN ('cash', 'benefit', 'bank_transfer', 'card', 'tap', 'other')),
  status text NOT NULL DEFAULT 'recorded' CONSTRAINT order_refunds_status
    CHECK (status IN ('recorded', 'pending', 'failed')),
  reference text CONSTRAINT order_refunds_reference CHECK (reference IS NULL OR char_length(reference) <= 200),
  note text CONSTRAINT order_refunds_note CHECK (note IS NULL OR char_length(note) <= 500),
  provider_refund_id text,
  provider_status text,
  failure text CONSTRAINT order_refunds_failure CHECK (failure IS NULL OR char_length(failure) <= 500),
  request_id uuid UNIQUE,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  settled_at timestamptz
);

CREATE INDEX IF NOT EXISTS order_refunds_order_idx ON public.order_refunds (order_id, created_at);

ALTER TABLE public.order_refunds ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS order_refunds_read ON public.order_refunds;
CREATE POLICY order_refunds_read ON public.order_refunds
  FOR SELECT TO authenticated
  USING ((SELECT is_super_admin()) OR brand_id = (SELECT staff_brand_id()));

REVOKE ALL ON public.order_refunds FROM anon, authenticated;
GRANT SELECT ON public.order_refunds TO authenticated;
GRANT ALL ON public.order_refunds TO service_role;

-- The order follows its recorded refunds.
CREATE OR REPLACE FUNCTION public.order_refunds_settle(p_order_id uuid)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_refunded numeric;
BEGIN
  SELECT COALESCE(sum(amount), 0) INTO v_refunded
    FROM public.order_refunds WHERE order_id = p_order_id AND status = 'recorded';
  PERFORM set_config('boutq.order_refund', 'on', true);
  UPDATE public.orders o
     SET refunded_amount = v_refunded,
         payment_status = CASE
           WHEN v_refunded > 0 AND v_refunded >= COALESCE(o.advance_paid, 0) - 0.0005 THEN 'refunded'
           ELSE o.payment_status
         END
   WHERE o.id = p_order_id;
  PERFORM set_config('boutq.order_refund', 'off', true);
  RETURN v_refunded;
END;
$function$;

REVOKE ALL ON FUNCTION public.order_refunds_settle(uuid) FROM PUBLIC, anon, authenticated;

-- Who may refund this order, and how much is left to refund. Raises the refusal.
CREATE OR REPLACE FUNCTION public.order_refund_check(p_order public.orders, p_amount numeric)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_held numeric;
  v_left numeric;
BEGIN
  IF auth.uid() IS NULL OR NOT public.can_access_brand(p_order.brand_id)
     OR NOT (COALESCE(public.is_admin(), false) OR COALESCE(public.has_permission('manage_orders'), false)) THEN
    RAISE EXCEPTION 'NOT_AUTHORIZED' USING ERRCODE = 'P0001';
  END IF;
  IF NOT (upper(COALESCE(p_order.fulfillment_status, '')) = 'CANCELLED'
          OR lower(COALESCE(p_order.status, '')) IN ('cancelled', 'canceled', 'refunded', 'voided', 'failed')) THEN
    RAISE EXCEPTION 'REFUND_ONLY_CANCELLED: a handed-over order is refunded through its return'
      USING ERRCODE = 'P0001';
  END IF;
  IF p_amount IS NULL OR round(p_amount, 3) <= 0 THEN
    RAISE EXCEPTION 'INVALID_REFUND_AMOUNT' USING ERRCODE = 'P0001';
  END IF;
  SELECT COALESCE(sum(amount), 0) INTO v_held
    FROM public.order_refunds WHERE order_id = p_order.id AND status IN ('recorded', 'pending');
  v_left := round(COALESCE(p_order.advance_paid, 0) - v_held, 3);
  IF round(p_amount, 3) > v_left THEN
    RAISE EXCEPTION 'REFUND_EXCEEDS_PAID: % left to refund', v_left USING ERRCODE = 'P0001';
  END IF;
  RETURN v_left;
END;
$function$;

REVOKE ALL ON FUNCTION public.order_refund_check(public.orders, numeric) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.record_order_refund(
  p_order_id uuid,
  p_amount numeric,
  p_method text,
  p_reference text DEFAULT NULL,
  p_note text DEFAULT NULL,
  p_request_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_order public.orders%ROWTYPE;
  v_method text := lower(btrim(COALESCE(p_method, '')));
  v_existing public.order_refunds%ROWTYPE;
  v_refund public.order_refunds%ROWTYPE;
  v_refunded numeric;
BEGIN
  IF p_request_id IS NOT NULL THEN
    SELECT * INTO v_existing FROM public.order_refunds WHERE request_id = p_request_id;
    IF FOUND THEN
      IF v_existing.order_id <> p_order_id THEN
        RAISE EXCEPTION 'NOT_AUTHORIZED' USING ERRCODE = 'P0001';
      END IF;
      RETURN jsonb_build_object('refund_id', v_existing.id, 'status', v_existing.status,
        'amount', v_existing.amount, 'refunded_amount',
        (SELECT refunded_amount FROM public.orders WHERE id = p_order_id));
    END IF;
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ORDER_NOT_FOUND' USING ERRCODE = 'P0001';
  END IF;
  PERFORM public.order_refund_check(v_order, p_amount);
  IF v_method NOT IN ('cash', 'benefit', 'bank_transfer', 'card', 'other') THEN
    RAISE EXCEPTION 'INVALID_REFUND_METHOD' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.order_refunds (brand_id, order_id, amount, currency, method, status, reference,
                                    note, request_id, created_by, settled_at)
  VALUES (v_order.brand_id, v_order.id, round(p_amount, 3), v_order.currency, v_method, 'recorded',
          NULLIF(left(btrim(COALESCE(p_reference, '')), 200), ''),
          NULLIF(left(btrim(COALESCE(p_note, '')), 500), ''),
          p_request_id, auth.uid(), now())
  RETURNING * INTO v_refund;

  v_refunded := public.order_refunds_settle(v_order.id);

  INSERT INTO public.activity_logs (user_id, brand_id, order_id, action, message_en, message_ar, metadata)
  VALUES (auth.uid(), v_order.brand_id, v_order.id, 'order_refunded',
          'Refunded ' || v_refund.amount || ' ' || COALESCE(v_order.currency, '') || ' (' || v_method || ')',
          'استرداد ' || v_refund.amount || ' ' || COALESCE(v_order.currency, '') || ' (' || v_method || ')',
          jsonb_build_object('refund_id', v_refund.id, 'amount', v_refund.amount, 'method', v_method,
                             'reference', v_refund.reference));

  RETURN jsonb_build_object('refund_id', v_refund.id, 'status', 'recorded', 'amount', v_refund.amount,
                            'refunded_amount', v_refunded);
END;
$function$;

REVOKE ALL ON FUNCTION public.record_order_refund(uuid, numeric, text, text, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_order_refund(uuid, numeric, text, text, text, uuid) TO authenticated, service_role;

-- A refund to the card, first step: held as pending while the server asks Tap.
CREATE OR REPLACE FUNCTION public.begin_order_tap_refund(
  p_order_id uuid,
  p_amount numeric,
  p_note text DEFAULT NULL,
  p_request_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_order public.orders%ROWTYPE;
  v_refund public.order_refunds%ROWTYPE;
BEGIN
  IF p_request_id IS NOT NULL THEN
    SELECT * INTO v_refund FROM public.order_refunds WHERE request_id = p_request_id;
    IF FOUND THEN
      IF v_refund.order_id <> p_order_id THEN
        RAISE EXCEPTION 'NOT_AUTHORIZED' USING ERRCODE = 'P0001';
      END IF;
      SELECT * INTO v_order FROM public.orders WHERE id = p_order_id;
      RETURN jsonb_build_object('refund_id', v_refund.id, 'status', v_refund.status,
        'brand_id', v_order.brand_id, 'charge_id', v_order.payment_gateway_reference,
        'currency', v_order.currency, 'amount', v_refund.amount);
    END IF;
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ORDER_NOT_FOUND' USING ERRCODE = 'P0001';
  END IF;
  PERFORM public.order_refund_check(v_order, p_amount);
  IF NULLIF(btrim(COALESCE(v_order.payment_gateway_reference, '')), '') IS NULL
     OR lower(btrim(COALESCE(v_order.payment_method, ''))) NOT IN (
       'card', 'tap', 'creimax', 'credit', 'credit_card', 'debit_card', 'apple_pay', 'google_pay') THEN
    RAISE EXCEPTION 'NO_CARD_CHARGE: this order was not paid by card online' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.order_refunds (brand_id, order_id, amount, currency, method, status, note,
                                    request_id, created_by)
  VALUES (v_order.brand_id, v_order.id, round(p_amount, 3), v_order.currency, 'tap', 'pending',
          NULLIF(left(btrim(COALESCE(p_note, '')), 500), ''), p_request_id, auth.uid())
  RETURNING * INTO v_refund;

  RETURN jsonb_build_object('refund_id', v_refund.id, 'status', 'pending', 'brand_id', v_order.brand_id,
                            'charge_id', v_order.payment_gateway_reference, 'currency', v_order.currency,
                            'amount', v_refund.amount);
END;
$function$;

REVOKE ALL ON FUNCTION public.begin_order_tap_refund(uuid, numeric, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.begin_order_tap_refund(uuid, numeric, text, uuid) TO authenticated, service_role;

-- A refund to the card, second step, from the server: what Tap said.
CREATE OR REPLACE FUNCTION public.finish_order_tap_refund(
  p_refund_id uuid,
  p_ok boolean,
  p_provider_refund_id text DEFAULT NULL,
  p_provider_status text DEFAULT NULL,
  p_failure text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_refund public.order_refunds%ROWTYPE;
  v_order public.orders%ROWTYPE;
  v_refunded numeric;
BEGIN
  SELECT * INTO v_refund FROM public.order_refunds WHERE id = p_refund_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'REFUND_NOT_FOUND' USING ERRCODE = 'P0001';
  END IF;
  IF v_refund.status <> 'pending' THEN
    RETURN jsonb_build_object('refund_id', v_refund.id, 'status', v_refund.status);
  END IF;
  SELECT * INTO v_order FROM public.orders WHERE id = v_refund.order_id FOR UPDATE;

  UPDATE public.order_refunds
     SET status = CASE WHEN p_ok THEN 'recorded' ELSE 'failed' END,
         provider_refund_id = left(p_provider_refund_id, 200),
         provider_status = left(p_provider_status, 60),
         reference = COALESCE(reference, left(p_provider_refund_id, 200)),
         failure = CASE WHEN p_ok THEN NULL ELSE left(COALESCE(p_failure, 'Tap refused the refund'), 500) END,
         settled_at = now()
   WHERE id = v_refund.id;

  v_refunded := public.order_refunds_settle(v_refund.order_id);

  INSERT INTO public.activity_logs (user_id, brand_id, order_id, action, message_en, message_ar, metadata)
  VALUES (v_refund.created_by, v_refund.brand_id, v_refund.order_id,
          CASE WHEN p_ok THEN 'order_refunded' ELSE 'order_refund_failed' END,
          CASE WHEN p_ok THEN 'Refunded ' || v_refund.amount || ' ' || COALESCE(v_refund.currency, '') || ' to the card through Tap'
               ELSE 'Card refund through Tap failed: ' || COALESCE(p_failure, '') END,
          CASE WHEN p_ok THEN 'استرداد ' || v_refund.amount || ' ' || COALESCE(v_refund.currency, '') || ' إلى البطاقة عبر Tap'
               ELSE 'تعذّر الاسترداد إلى البطاقة عبر Tap: ' || COALESCE(p_failure, '') END,
          jsonb_build_object('refund_id', v_refund.id, 'amount', v_refund.amount, 'method', 'tap',
                             'provider_refund_id', p_provider_refund_id, 'provider_status', p_provider_status));

  RETURN jsonb_build_object('refund_id', v_refund.id,
                            'status', CASE WHEN p_ok THEN 'recorded' ELSE 'failed' END,
                            'refunded_amount', v_refunded);
END;
$function$;

REVOKE ALL ON FUNCTION public.finish_order_tap_refund(uuid, boolean, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finish_order_tap_refund(uuid, boolean, text, text, text) TO service_role;

-- A card refund left pending (Tap could not be reached to answer): an admin, having looked at the
-- store's Tap dashboard, says whether the money went back (recorded, with Tap's reference) or not
-- (failed, the amount free again).
CREATE OR REPLACE FUNCTION public.resolve_pending_order_refund(
  p_refund_id uuid,
  p_refunded boolean,
  p_reference text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_refund public.order_refunds%ROWTYPE;
  v_refunded numeric;
BEGIN
  SELECT * INTO v_refund FROM public.order_refunds WHERE id = p_refund_id FOR UPDATE;
  IF NOT FOUND OR auth.uid() IS NULL OR NOT public.can_access_brand(v_refund.brand_id)
     OR NOT COALESCE(public.is_admin(), false) THEN
    RAISE EXCEPTION 'NOT_AUTHORIZED' USING ERRCODE = 'P0001';
  END IF;
  IF v_refund.status <> 'pending' THEN
    RAISE EXCEPTION 'REFUND_NOT_PENDING' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.order_refunds
     SET status = CASE WHEN p_refunded THEN 'recorded' ELSE 'failed' END,
         reference = COALESCE(NULLIF(left(btrim(COALESCE(p_reference, '')), 200), ''), reference),
         failure = CASE WHEN p_refunded THEN NULL ELSE 'Not refunded (checked by an admin)' END,
         settled_at = now()
   WHERE id = v_refund.id;
  v_refunded := public.order_refunds_settle(v_refund.order_id);

  INSERT INTO public.activity_logs (user_id, brand_id, order_id, action, message_en, message_ar, metadata)
  VALUES (auth.uid(), v_refund.brand_id, v_refund.order_id,
          CASE WHEN p_refunded THEN 'order_refunded' ELSE 'order_refund_failed' END,
          CASE WHEN p_refunded THEN 'Card refund of ' || v_refund.amount || ' confirmed by an admin'
               ELSE 'Card refund of ' || v_refund.amount || ' marked not refunded by an admin' END,
          CASE WHEN p_refunded THEN 'تأكيد استرداد ' || v_refund.amount || ' إلى البطاقة'
               ELSE 'تسجيل أن استرداد ' || v_refund.amount || ' إلى البطاقة لم يتم' END,
          jsonb_build_object('refund_id', v_refund.id, 'amount', v_refund.amount));

  RETURN jsonb_build_object('refund_id', v_refund.id,
                            'status', CASE WHEN p_refunded THEN 'recorded' ELSE 'failed' END,
                            'refunded_amount', v_refunded);
END;
$function$;

REVOKE ALL ON FUNCTION public.resolve_pending_order_refund(uuid, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resolve_pending_order_refund(uuid, boolean, text) TO authenticated, service_role;

-- What was refunded is the database's to write.
CREATE OR REPLACE FUNCTION public.orders_refund_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.refunded_amount IS DISTINCT FROM OLD.refunded_amount
     AND current_setting('boutq.order_refund', true) IS DISTINCT FROM 'on' THEN
    NEW.refunded_amount := OLD.refunded_amount;
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.orders_refund_guard() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_orders_refund_guard ON public.orders;
CREATE TRIGGER trg_orders_refund_guard
  BEFORE UPDATE OF refunded_amount ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.orders_refund_guard();

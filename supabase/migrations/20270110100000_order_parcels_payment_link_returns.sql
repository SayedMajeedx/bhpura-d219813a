-- Parcels with a tracking number, a payment link for an order, and returns asked for without an
-- account (the function refinements of 2026-12-25).
--
-- 1. A parcel is a record of what left the store: its carrier, tracking number and link, and which
--    pieces are in it, so an order can go in more than one. It never moves stock or the order's
--    stage (`set_order_stage` does), and never holds more of a line than was ordered.
-- 2. A shopper sends the transfer's receipt for an order placed without one (staff typed it in)
--    from the order's payment page. The staff check it as they check any receipt.
-- 3. A return is asked for by the order's own customer: any signed-in account could ask for one on
--    another customer's order once it knew its id. The days allowed count from the hand-over, not
--    from the order: a piece made in three weeks arrived with its fourteen days already gone.

-- 1. Parcels ----------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.order_parcels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  number integer NOT NULL,
  carrier text CHECK (char_length(carrier) BETWEEN 1 AND 60),
  tracking_number text CHECK (char_length(tracking_number) BETWEEN 1 AND 80),
  tracking_url text CHECK (char_length(tracking_url) <= 500 AND tracking_url ~ '^https://[^\s]+$'),
  request_id uuid UNIQUE,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_id, number)
);
CREATE INDEX IF NOT EXISTS order_parcels_brand_idx ON public.order_parcels (brand_id);

CREATE TABLE IF NOT EXISTS public.order_parcel_lines (
  parcel_id uuid NOT NULL REFERENCES public.order_parcels(id) ON DELETE CASCADE,
  order_item_id uuid NOT NULL REFERENCES public.order_items(id) ON DELETE CASCADE,
  quantity integer NOT NULL CHECK (quantity > 0),
  PRIMARY KEY (parcel_id, order_item_id)
);
CREATE INDEX IF NOT EXISTS order_parcel_lines_item_idx ON public.order_parcel_lines (order_item_id);

ALTER TABLE public.order_parcels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_parcel_lines ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.order_parcels, public.order_parcel_lines FROM anon, authenticated;
GRANT SELECT ON public.order_parcels, public.order_parcel_lines TO authenticated;
GRANT ALL ON public.order_parcels, public.order_parcel_lines TO service_role;

DROP POLICY IF EXISTS order_parcels_read ON public.order_parcels;
CREATE POLICY order_parcels_read ON public.order_parcels FOR SELECT TO authenticated
  USING ((SELECT is_super_admin()) OR brand_id = (SELECT staff_brand_id()));
-- The order's own customer follows it from their account (what is in each parcel stays the staff's).
DROP POLICY IF EXISTS order_parcels_self_read ON public.order_parcels;
CREATE POLICY order_parcels_self_read ON public.order_parcels FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.orders o
     WHERE o.id = order_parcels.order_id AND public.storefront_user_owns_customer(o.customer_id)
  ));
DROP POLICY IF EXISTS order_parcel_lines_read ON public.order_parcel_lines;
CREATE POLICY order_parcel_lines_read ON public.order_parcel_lines FOR SELECT TO authenticated
  USING (parcel_id IN (
    SELECT p.id FROM public.order_parcels p
     WHERE (SELECT is_super_admin()) OR p.brand_id = (SELECT staff_brand_id())
  ));

CREATE OR REPLACE FUNCTION public.record_order_parcel(
  p_order_id uuid,
  p_lines jsonb,
  p_carrier text DEFAULT NULL,
  p_tracking_number text DEFAULT NULL,
  p_tracking_url text DEFAULT NULL,
  p_request_id uuid DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
  v_order public.orders%ROWTYPE;
  v_parcel public.order_parcels%ROWTYPE;
  v_line jsonb;
  v_item public.order_items%ROWTYPE;
  v_quantity integer;
  v_left integer;
  v_carrier text := NULLIF(btrim(COALESCE(p_carrier, '')), '');
  v_tracking text := NULLIF(btrim(COALESCE(p_tracking_number, '')), '');
  v_url text := NULLIF(btrim(COALESCE(p_tracking_url, '')), '');
BEGIN
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ORDER_NOT_FOUND' USING ERRCODE = 'P0001';
  END IF;
  IF NOT COALESCE(public.can_access_brand(v_order.brand_id), false)
     OR NOT (COALESCE(public.is_admin(), false)
             OR COALESCE(public.has_permission('manage_orders'), false)) THEN
    RAISE EXCEPTION 'NOT_AUTHORIZED' USING ERRCODE = 'P0001';
  END IF;

  IF p_request_id IS NOT NULL THEN
    SELECT * INTO v_parcel FROM public.order_parcels WHERE request_id = p_request_id;
    IF FOUND THEN
      IF v_parcel.order_id <> p_order_id THEN
        RAISE EXCEPTION 'NOT_AUTHORIZED' USING ERRCODE = 'P0001';
      END IF;
      RETURN jsonb_build_object('parcel_id', v_parcel.id, 'number', v_parcel.number);
    END IF;
  END IF;

  IF lower(COALESCE(NULLIF(btrim(v_order.fulfillment_method), ''), 'delivery')) <> 'delivery' THEN
    RAISE EXCEPTION 'STAGE_NOT_FOR_ORDER' USING ERRCODE = 'P0001';
  END IF;
  IF lower(COALESCE(v_order.status, '')) IN ('cancelled', 'canceled', 'refunded', 'voided', 'failed') THEN
    RAISE EXCEPTION 'ORDER_CANCELLED' USING ERRCODE = 'P0001';
  END IF;
  IF char_length(COALESCE(v_carrier, '')) > 60 OR char_length(COALESCE(v_tracking, '')) > 80 THEN
    RAISE EXCEPTION 'VALUE_TOO_LONG' USING ERRCODE = 'P0001';
  END IF;
  IF v_url IS NOT NULL AND (char_length(v_url) > 500 OR v_url !~ '^https://[^\s]+$') THEN
    RAISE EXCEPTION 'INVALID_LINK' USING ERRCODE = 'P0001';
  END IF;
  IF jsonb_typeof(p_lines) IS DISTINCT FROM 'array' OR jsonb_array_length(p_lines) = 0 THEN
    RAISE EXCEPTION 'NOTHING_IN_PARCEL' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.order_parcels
    (brand_id, order_id, number, carrier, tracking_number, tracking_url, request_id, created_by)
  VALUES (
    v_order.brand_id, v_order.id,
    (SELECT COALESCE(max(number), 0) + 1 FROM public.order_parcels WHERE order_id = v_order.id),
    v_carrier, v_tracking, v_url, p_request_id, auth.uid())
  RETURNING * INTO v_parcel;

  FOR v_line IN SELECT * FROM jsonb_array_elements(p_lines) LOOP
    v_quantity := (v_line->>'quantity')::integer;
    SELECT * INTO v_item FROM public.order_items
     WHERE id = (v_line->>'order_item_id')::uuid AND order_id = v_order.id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'ORDER_ITEM_NOT_FOUND' USING ERRCODE = 'P0001';
    END IF;
    SELECT v_item.quantity - COALESCE(sum(l.quantity), 0) INTO v_left
      FROM public.order_parcel_lines l WHERE l.order_item_id = v_item.id;
    IF v_quantity IS NULL OR v_quantity < 1 OR v_quantity > v_left THEN
      RAISE EXCEPTION 'MORE_THAN_LEFT:%', v_item.id USING ERRCODE = 'P0001';
    END IF;
    INSERT INTO public.order_parcel_lines (parcel_id, order_item_id, quantity)
    VALUES (v_parcel.id, v_item.id, v_quantity);
  END LOOP;

  INSERT INTO public.activity_logs (user_id, brand_id, order_id, action, message_en, message_ar, metadata)
  VALUES (auth.uid(), v_order.brand_id, v_order.id, 'parcel_recorded',
    'Parcel ' || v_parcel.number || ' sent' || COALESCE(' with ' || v_carrier, '') || COALESCE(' (' || v_tracking || ')', ''),
    'أُرسل الطرد ' || v_parcel.number || COALESCE(' مع ' || v_carrier, '') || COALESCE(' (' || v_tracking || ')', ''),
    jsonb_build_object('parcel_id', v_parcel.id, 'number', v_parcel.number));

  RETURN jsonb_build_object('parcel_id', v_parcel.id, 'number', v_parcel.number);
END;
$function$;

-- A parcel recorded by mistake: taken off, its pieces are left to send again.
CREATE OR REPLACE FUNCTION public.remove_order_parcel(p_parcel_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
  v_parcel public.order_parcels%ROWTYPE;
BEGIN
  SELECT * INTO v_parcel FROM public.order_parcels WHERE id = p_parcel_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'PARCEL_NOT_FOUND' USING ERRCODE = 'P0001';
  END IF;
  IF NOT COALESCE(public.can_access_brand(v_parcel.brand_id), false)
     OR NOT (COALESCE(public.is_admin(), false)
             OR COALESCE(public.has_permission('manage_orders'), false)) THEN
    RAISE EXCEPTION 'NOT_AUTHORIZED' USING ERRCODE = 'P0001';
  END IF;
  DELETE FROM public.order_parcels WHERE id = v_parcel.id;
  INSERT INTO public.activity_logs (user_id, brand_id, order_id, action, message_en, message_ar, metadata)
  VALUES (auth.uid(), v_parcel.brand_id, v_parcel.order_id, 'parcel_removed',
    'Parcel ' || v_parcel.number || ' taken off', 'أُلغي تسجيل الطرد ' || v_parcel.number,
    jsonb_build_object('number', v_parcel.number, 'tracking_number', v_parcel.tracking_number));
END;
$function$;

REVOKE ALL ON FUNCTION public.record_order_parcel(uuid, jsonb, text, text, text, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.remove_order_parcel(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_order_parcel(uuid, jsonb, text, text, text, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.remove_order_parcel(uuid) TO authenticated, service_role;

-- 2. The payment link ---------------------------------------------------------------------------

-- What the order still asks for now, or null when its payment page has nothing to ask: paid or
-- part paid already, closed, or a transfer waiting to be checked. The amount is what approving
-- the transfer records (approve_benefit_payment): the advance, else a booking's deposit, else
-- the total, less what gift cards paid.
CREATE OR REPLACE FUNCTION public.order_payment_link_due(p_order_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
  v_order public.orders%ROWTYPE;
  v_due numeric;
BEGIN
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('state', 'missing');
  END IF;
  IF lower(COALESCE(v_order.status, '')) IN ('cancelled', 'canceled', 'refunded', 'voided', 'failed') THEN
    RETURN jsonb_build_object('state', 'closed');
  END IF;
  IF v_order.payment_status = 'paid'
     OR COALESCE(v_order.advance_paid, 0) > COALESCE(v_order.gift_card_paid, 0) + 0.0005
     OR COALESCE(v_order.total, 0) <= 0 THEN
    RETURN jsonb_build_object('state', 'paid');
  END IF;
  IF v_order.benefit_receipt_key IS NOT NULL THEN
    RETURN jsonb_build_object('state', 'checking');
  END IF;
  v_due := public.order_advance_due(p_order_id);
  IF v_due IS NULL THEN
    SELECT b.deposit_amount INTO v_due FROM public.bookings b
     WHERE b.order_id = p_order_id AND b.deposit_amount > 0 LIMIT 1;
  END IF;
  v_due := LEAST(COALESCE(v_due, v_order.total), v_order.total);
  RETURN jsonb_build_object(
    'state', 'open',
    'due', GREATEST(0, v_due - COALESCE(v_order.gift_card_paid, 0)),
    'part', v_due < v_order.total);
END;
$function$;

-- Puts an uploaded receipt on the order its link belongs to. The order then waits for the staff's
-- check like any transfer; nothing is recorded as paid here. A draft staff typed in stays a draft.
CREATE OR REPLACE FUNCTION public.attach_order_transfer_receipt(p_invoice_token uuid, p_receipt_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
  v_order public.orders%ROWTYPE;
  v_receipt public.pending_benefit_receipts%ROWTYPE;
  v_state text;
BEGIN
  SELECT * INTO v_order FROM public.orders WHERE public_invoice_token = p_invoice_token FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ORDER_NOT_FOUND' USING ERRCODE = 'P0001';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.business_settings s
                  WHERE s.brand_id = v_order.brand_id AND s.benefit_enabled) THEN
    RAISE EXCEPTION 'PAYMENT_METHOD_DISABLED' USING ERRCODE = 'P0001';
  END IF;
  v_state := public.order_payment_link_due(v_order.id)->>'state';
  IF v_state <> 'open' THEN
    RAISE EXCEPTION 'NOTHING_TO_PAY:%', v_state USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_receipt FROM public.pending_benefit_receipts
   WHERE id = p_receipt_id AND brand_id = v_order.brand_id
     AND uploaded_at IS NOT NULL AND consumed_at IS NULL AND expires_at > now()
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'BENEFIT_RECEIPT_INVALID' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.orders
     SET payment_method = 'benefit',
         benefit_receipt_key = v_receipt.object_key,
         benefit_receipt_url = v_receipt.public_url,
         benefit_receipt_uploaded_at = now(),
         benefit_receipt_rejected_at = NULL,
         benefit_receipt_rejection_reason = NULL,
         updated_at = now()
   WHERE id = v_order.id;
  UPDATE public.pending_benefit_receipts SET consumed_at = now() WHERE id = v_receipt.id;

  INSERT INTO public.activity_logs (brand_id, order_id, action, message_en, message_ar)
  VALUES (v_order.brand_id, v_order.id, 'receipt_uploaded',
    'The customer sent a transfer receipt from the payment link',
    'أرسل العميل إيصال التحويل من رابط الدفع');
  RETURN jsonb_build_object('order_id', v_order.id);
END;
$function$;

REVOKE ALL ON FUNCTION public.order_payment_link_due(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.attach_order_transfer_receipt(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.order_payment_link_due(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.attach_order_transfer_receipt(uuid, uuid) TO service_role;

-- 3. Returns ------------------------------------------------------------------------------------
-- The live function with two statements changed: who may ask, and the day the window counts from.

CREATE OR REPLACE FUNCTION public.rpc_create_return_request(p_brand_id uuid, p_order_id uuid, p_requested_by text, p_reason text, p_reason_details text, p_preferred_compensation text, p_items jsonb, p_pickup_address jsonb DEFAULT NULL::jsonb, p_images text[] DEFAULT '{}'::text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_order public.orders%ROWTYPE;
    v_policy public.brand_return_policies%ROWTYPE;
    v_return_id UUID;
    v_return_seq INT;
    v_return_number TEXT;
    v_item JSONB;
    v_order_item public.order_items%ROWTYPE;
    v_item_qty INT;
    v_already_returned_qty INT;
    v_total_item_refund NUMERIC(12,3) := 0.000;
    v_pro_rated_discount NUMERIC(12,3) := 0.000;
    v_tax_refund NUMERIC(12,3) := 0.000;
    v_return_fee NUMERIC(12,3) := 0.000;
    v_net_refund NUMERIC(12,3) := 0.000;
    v_order_days_old INT;
    v_order_subtotal NUMERIC(12,3);
    v_order_discount NUMERIC(12,3);
    v_discount_ratio NUMERIC(12,6) := 0;
    v_tax_rate NUMERIC(12,6) := 0;
    v_req_type TEXT := 'return';
    v_has_exchange BOOLEAN := false;
    v_has_return BOOLEAN := false;
    v_user_id UUID := auth.uid();
BEGIN
    SELECT * INTO v_order FROM public.orders WHERE id = p_order_id AND brand_id = p_brand_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'ORDER_NOT_FOUND');
    END IF;

    IF p_requested_by = 'admin' THEN
        IF NOT public.can_access_brand(p_brand_id) OR NOT public.has_permission('manage_orders') THEN
            RETURN jsonb_build_object('success', false, 'error', 'NOT_AUTHORIZED');
        END IF;
    ELSE
        -- The order's own customer, the store's staff, or the server, which has matched the
        -- order's number with the phone it was placed with (the tracking page).
        IF NOT EXISTS (
            SELECT 1 FROM public.customers c
            WHERE c.id = v_order.customer_id AND c.auth_user_id = v_user_id
        ) AND NOT COALESCE(public.can_access_brand(p_brand_id), false)
          AND COALESCE(auth.role(), '') <> 'service_role' THEN
            RETURN jsonb_build_object('success', false, 'error', 'NOT_AUTHORIZED_CUSTOMER');
        END IF;
    END IF;

    SELECT * INTO v_policy FROM public.brand_return_policies WHERE brand_id = p_brand_id;
    IF NOT FOUND THEN
        INSERT INTO public.brand_return_policies (brand_id) VALUES (p_brand_id) RETURNING * INTO v_policy;
    END IF;

    IF p_requested_by != 'admin' THEN
        v_order_days_old := EXTRACT(DAY FROM (NOW() - COALESCE(v_order.delivered_at, v_order.completed_at, v_order.created_at)))::INT;
        IF v_order_days_old > v_policy.return_window_days THEN
            RETURN jsonb_build_object(
                'success', false, 
                'error', 'RETURN_WINDOW_EXPIRED', 
                'details', format('Order is %s days old, limit is %s days', v_order_days_old, v_policy.return_window_days)
            );
        END IF;
    END IF;

    v_order_subtotal := COALESCE(v_order.subtotal, 0);
    v_order_discount := COALESCE(v_order.discount, 0);
    IF v_order_subtotal > 0 AND v_order_discount > 0 THEN
        v_discount_ratio := v_order_discount / v_order_subtotal;
    END IF;
    IF COALESCE(v_order.tax_rate, 0) > 0 THEN
        v_tax_rate := v_order.tax_rate / 100.0;
    ELSIF v_order_subtotal > 0 AND COALESCE(v_order.tax_amount, 0) > 0 THEN
        v_tax_rate := v_order.tax_amount / v_order_subtotal;
    END IF;

    IF v_policy.customer_shipping_fee_borne_by = 'customer' THEN
        v_return_fee := COALESCE(v_policy.return_shipping_fee, 0);
    END IF;

    SELECT COUNT(*) + 1 INTO v_return_seq 
    FROM public.return_requests 
    WHERE brand_id = p_brand_id;
    
    v_return_number := format('RET-%s-%s', COALESCE(v_order.invoice_number, 1000), LPAD(v_return_seq::TEXT, 2, '0'));

    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
        IF (v_item->>'action_type') = 'exchange' THEN
            v_has_exchange := true;
        ELSE
            v_has_return := true;
        END IF;
    END LOOP;

    IF v_has_exchange AND v_has_return THEN
        v_req_type := 'both';
    ELSIF v_has_exchange THEN
        v_req_type := 'exchange';
    ELSE
        v_req_type := 'return';
    END IF;

    INSERT INTO public.return_requests (
        brand_id, order_id, customer_id, return_number, status, type,
        requested_by, requested_by_user_id, reason, reason_details,
        preferred_compensation, images, pickup_address, return_fee
    ) VALUES (
        p_brand_id, p_order_id, v_order.customer_id, v_return_number,
        CASE WHEN v_policy.auto_approve_policy THEN 'approved' ELSE 'new' END,
        v_req_type, p_requested_by, v_user_id, p_reason, p_reason_details,
        p_preferred_compensation, p_images, p_pickup_address, v_return_fee
    ) RETURNING id INTO v_return_id;

    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
        v_item_qty := (v_item->>'quantity')::INT;
        IF v_item_qty <= 0 THEN RAISE EXCEPTION 'INVALID_ITEM_QUANTITY'; END IF;

        SELECT * INTO v_order_item 
        FROM public.order_items 
        WHERE id = (v_item->>'order_item_id')::UUID 
          AND order_id = p_order_id 
          AND brand_id = p_brand_id;

        IF NOT FOUND THEN RAISE EXCEPTION 'ORDER_ITEM_NOT_FOUND'; END IF;

        IF p_requested_by != 'admin' THEN
            IF v_order_item.product_id = ANY(v_policy.excluded_product_ids) THEN
                RAISE EXCEPTION 'ITEM_EXCLUDED_FROM_RETURN';
            END IF;
            IF NOT v_policy.allow_discounted_items AND v_order_discount > 0 THEN
                RAISE EXCEPTION 'DISCOUNTED_ITEMS_NOT_RETURNABLE';
            END IF;
        END IF;

        SELECT COALESCE(SUM(ri.quantity), 0) INTO v_already_returned_qty
        FROM public.return_items ri
        JOIN public.return_requests rr ON rr.id = ri.return_id
        WHERE ri.order_item_id = v_order_item.id
          AND rr.status NOT IN ('cancelled', 'rejected');

        IF (v_already_returned_qty + v_item_qty) > v_order_item.quantity THEN
            RAISE EXCEPTION 'EXCEEDS_PURCHASED_QUANTITY: Purchased %s, Already requested %s, Attempting %s',
                v_order_item.quantity, v_already_returned_qty, v_item_qty;
        END IF;

        v_total_item_refund := v_total_item_refund + (v_order_item.unit_price * v_item_qty);

        INSERT INTO public.return_items (
            brand_id, return_id, order_item_id, product_id, variant_id,
            quantity, unit_price, total_price, reason, action_type, replacement_variant_id
        ) VALUES (
            p_brand_id, v_return_id, v_order_item.id, v_order_item.product_id, v_order_item.variant_id,
            v_item_qty, v_order_item.unit_price, v_order_item.unit_price * v_item_qty,
            COALESCE(v_item->>'item_reason', p_reason),
            COALESCE(v_item->>'action_type', 'return'),
            CASE WHEN (v_item->>'replacement_variant_id') IS NOT NULL AND (v_item->>'replacement_variant_id') != ''
                 THEN (v_item->>'replacement_variant_id')::UUID ELSE NULL END
        );
    END LOOP;

    v_pro_rated_discount := v_total_item_refund * v_discount_ratio;
    v_tax_refund := (v_total_item_refund - v_pro_rated_discount) * v_tax_rate;
    v_net_refund := GREATEST(0, (v_total_item_refund - v_pro_rated_discount + v_tax_refund - v_return_fee));

    UPDATE public.return_requests
    SET total_item_refund = v_total_item_refund,
        pro_rated_discount_deduction = v_pro_rated_discount,
        tax_refund = v_tax_refund,
        net_refund_amount = v_net_refund
    WHERE id = v_return_id;

    RETURN jsonb_build_object(
        'success', true,
        'return_id', v_return_id,
        'return_number', v_return_number,
        'net_refund', v_net_refund
    );
END;
$function$;

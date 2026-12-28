-- Customer return boundary: lock the order before checking eligibility and allocating quantities.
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
    IF p_requested_by IS NULL OR p_requested_by NOT IN ('admin', 'customer')
       OR p_preferred_compensation IS NULL OR p_preferred_compensation NOT IN ('refund_original', 'store_credit', 'exchange')
       OR NULLIF(btrim(p_reason), '') IS NULL
       OR jsonb_typeof(p_items) IS DISTINCT FROM 'array' THEN
        RETURN jsonb_build_object('success', false, 'error', 'INVALID_RETURN_REQUEST');
    END IF;
    IF jsonb_array_length(p_items) NOT BETWEEN 1 AND 100 THEN
        RETURN jsonb_build_object('success', false, 'error', 'INVALID_RETURN_ITEMS');
    END IF;
    IF EXISTS (
        SELECT 1 FROM jsonb_array_elements(p_items) AS item
        WHERE jsonb_typeof(item) IS DISTINCT FROM 'object'
           OR COALESCE(item->>'order_item_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
           OR jsonb_typeof(item->'quantity') IS DISTINCT FROM 'number'
           OR COALESCE(item->>'quantity', '') !~ '^[1-9][0-9]{0,8}$'
           OR COALESCE(item->>'action_type', 'return') NOT IN ('return', 'exchange')
           OR (p_requested_by = 'customer' AND NULLIF(item->>'replacement_variant_id', '') IS NOT NULL)
    ) OR (SELECT count(DISTINCT lower(item->>'order_item_id')) FROM jsonb_array_elements(p_items) AS item)
         <> jsonb_array_length(p_items) THEN
        RETURN jsonb_build_object('success', false, 'error', 'INVALID_RETURN_ITEMS');
    END IF;

    SELECT * INTO v_order FROM public.orders WHERE id = p_order_id AND brand_id = p_brand_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'ORDER_NOT_FOUND');
    END IF;

    IF p_requested_by = 'admin' THEN
        IF NOT COALESCE(public.can_access_brand(p_brand_id), false) OR NOT (COALESCE(public.is_admin(), false) OR COALESCE(public.has_permission('manage_orders'), false)) THEN
            RETURN jsonb_build_object('success', false, 'error', 'NOT_AUTHORIZED');
        END IF;
    ELSE
        -- The order's own customer, the store's staff, or the server, which has matched the
        -- order's number with the phone it was placed with (the tracking page).
        IF NOT EXISTS (
            SELECT 1 FROM public.customers c
            WHERE c.id = v_order.customer_id AND c.auth_user_id = v_user_id
        ) AND NOT (COALESCE(public.can_access_brand(p_brand_id), false) AND (COALESCE(public.is_admin(), false) OR COALESCE(public.has_permission('manage_orders'), false)))
          AND COALESCE(auth.role(), '') <> 'service_role' THEN
            RETURN jsonb_build_object('success', false, 'error', 'NOT_AUTHORIZED_CUSTOMER');
        END IF;
    END IF;

    IF p_requested_by = 'customer' THEN
        IF char_length(p_reason) > 200 OR char_length(COALESCE(p_reason_details, '')) > 1000 THEN
            RETURN jsonb_build_object('success', false, 'error', 'INVALID_RETURN_REQUEST');
        END IF;
        IF lower(COALESCE(NULLIF(btrim(v_order.fulfillment_method), ''), 'delivery')) NOT IN ('delivery', 'pickup')
           OR lower(COALESCE(v_order.status, '')) IN ('draft', 'cancelled', 'canceled', 'refunded', 'voided', 'failed', 'returned')
           OR lower(COALESCE(v_order.payment_status, '')) IN ('refunded', 'voided', 'failed', 'declined')
           OR NOT (lower(COALESCE(v_order.status, '')) IN ('completed', 'delivered', 'picked_up')
                   OR upper(COALESCE(v_order.fulfillment_status, '')) IN ('COMPLETED', 'DELIVERED', 'PICKED_UP'))
           OR COALESCE(v_order.delivered_at, v_order.completed_at) IS NULL
           OR COALESCE(v_order.delivered_at, v_order.completed_at) > now() THEN
            RETURN jsonb_build_object('success', false, 'error', 'ORDER_NOT_HANDED_OVER');
        END IF;
    END IF;

    SELECT * INTO v_policy FROM public.brand_return_policies WHERE brand_id = p_brand_id;
    IF NOT FOUND THEN
        IF p_requested_by = 'customer' THEN
            RETURN jsonb_build_object('success', false, 'error', 'RETURN_POLICY_UNAVAILABLE');
        END IF;
        INSERT INTO public.brand_return_policies (brand_id) VALUES (p_brand_id)
        ON CONFLICT (brand_id) DO NOTHING;
        SELECT * INTO v_policy FROM public.brand_return_policies WHERE brand_id = p_brand_id;
    END IF;

    IF p_requested_by = 'customer' THEN
        v_order_days_old := floor(extract(epoch FROM (now() - COALESCE(v_order.delivered_at, v_order.completed_at))) / 86400)::int;
        IF COALESCE(v_policy.return_window_days, 0) <= 0 OR v_order_days_old > v_policy.return_window_days THEN
            RETURN jsonb_build_object('success', false, 'error', 'RETURN_WINDOW_EXPIRED');
        END IF;
        IF NOT COALESCE(p_preferred_compensation = ANY(v_policy.allowed_compensation_methods), false) THEN
            RETURN jsonb_build_object('success', false, 'error', 'COMPENSATION_NOT_ALLOWED');
        END IF;
        -- The online form cannot verify a whole-order-only or category-specific policy.
        -- Staff can assess the return through the existing admin workflow.
        IF NOT v_policy.allow_partial_returns OR COALESCE(cardinality(v_policy.excluded_category_ids), 0) > 0 THEN
            RETURN jsonb_build_object('success', false, 'error', 'RETURN_REQUIRES_STAFF_REVIEW');
        END IF;
        IF v_policy.require_images THEN
            RETURN jsonb_build_object('success', false, 'error', 'RETURN_IMAGES_REQUIRED');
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

    PERFORM pg_advisory_xact_lock(hashtextextended('return-number:' || p_brand_id::text, 0));
    SELECT GREATEST(COUNT(*) + 1, COALESCE(MAX(CASE WHEN return_number ~ '-[0-9]{1,9}$'
        THEN substring(return_number from '([0-9]+)$')::int ELSE 0 END), 0) + 1) INTO v_return_seq 
    FROM public.return_requests 
    WHERE brand_id = p_brand_id;
    
    v_return_number := format('RET-%s-%s', COALESCE(v_order.invoice_number, 1000), LPAD(v_return_seq::TEXT, GREATEST(2, length(v_return_seq::text)), '0'));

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
          AND rr.brand_id = p_brand_id AND rr.order_id = p_order_id
          AND COALESCE(rr.status, '') NOT IN ('cancelled', 'rejected');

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

REVOKE ALL ON FUNCTION public.rpc_create_return_request(uuid, uuid, text, text, text, text, jsonb, jsonb, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_create_return_request(uuid, uuid, text, text, text, text, jsonb, jsonb, text[]) TO authenticated, service_role;

-- A customer must not bypass the validated RPC by inserting an arbitrary return header.
DROP POLICY IF EXISTS return_requests_customer_insert ON public.return_requests;

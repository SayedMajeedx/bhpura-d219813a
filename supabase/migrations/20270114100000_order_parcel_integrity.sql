-- Phase 5B: serialize parcel corrections with the order's stage; retain removed request ids
-- so a delayed retry cannot recreate a cancelled parcel. No stock/payment writes here.
CREATE TABLE IF NOT EXISTS public.order_parcel_removed_requests (
  request_id uuid PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS order_parcel_removed_requests_order_idx
  ON public.order_parcel_removed_requests (order_id);
ALTER TABLE public.order_parcel_removed_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.order_parcel_removed_requests FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.order_parcel_removed_requests TO service_role;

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
  v_stage text;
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

  IF char_length(COALESCE(v_carrier, '')) > 60 OR char_length(COALESCE(v_tracking, '')) > 80 THEN
    RAISE EXCEPTION 'VALUE_TOO_LONG' USING ERRCODE = 'P0001';
  END IF;
  IF v_url IS NOT NULL AND (char_length(v_url) > 500 OR v_url !~ '^https://[^\s]+$') THEN
    RAISE EXCEPTION 'INVALID_LINK' USING ERRCODE = 'P0001';
  END IF;
  IF jsonb_typeof(p_lines) IS DISTINCT FROM 'array' OR jsonb_array_length(p_lines) = 0 THEN
    RAISE EXCEPTION 'NOTHING_IN_PARCEL' USING ERRCODE = 'P0001';
  END IF;

  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_lines) l
     WHERE jsonb_typeof(l->'quantity') IS DISTINCT FROM 'number'
        OR (l->>'quantity') !~ '^[1-9][0-9]*$'
        OR l->>'order_item_id' IS NULL
  ) OR (SELECT count(*) FROM jsonb_array_elements(p_lines))
     <> (SELECT count(DISTINCT (l->>'order_item_id')::uuid) FROM jsonb_array_elements(p_lines) l) THEN
    RAISE EXCEPTION 'INVALID_PARCEL_LINES' USING ERRCODE = 'P0001';
  END IF;

  IF p_request_id IS NOT NULL THEN
    SELECT * INTO v_parcel FROM public.order_parcels WHERE request_id = p_request_id;
    IF FOUND THEN
      IF v_parcel.order_id <> p_order_id OR v_parcel.brand_id <> v_order.brand_id THEN
        RAISE EXCEPTION 'NOT_AUTHORIZED' USING ERRCODE = 'P0001';
      END IF;
      IF v_parcel.carrier IS DISTINCT FROM v_carrier
         OR v_parcel.tracking_number IS DISTINCT FROM v_tracking
         OR v_parcel.tracking_url IS DISTINCT FROM v_url
         OR (SELECT count(*) FROM public.order_parcel_lines WHERE parcel_id = v_parcel.id)
            <> jsonb_array_length(p_lines)
         OR EXISTS (
           SELECT 1 FROM jsonb_array_elements(p_lines) l
            WHERE NOT EXISTS (
              SELECT 1 FROM public.order_parcel_lines pl WHERE pl.parcel_id = v_parcel.id
                AND pl.order_item_id = (l->>'order_item_id')::uuid
                AND pl.quantity = (l->>'quantity')::integer
            )
         ) THEN
        RAISE EXCEPTION 'PARCEL_REQUEST_CONFLICT' USING ERRCODE = 'P0001';
      END IF;
      RETURN jsonb_build_object('parcel_id', v_parcel.id, 'number', v_parcel.number);
    END IF;
    IF EXISTS (SELECT 1 FROM public.order_parcel_removed_requests WHERE request_id = p_request_id) THEN
      RAISE EXCEPTION 'PARCEL_REQUEST_REMOVED' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  IF lower(COALESCE(NULLIF(btrim(v_order.fulfillment_method), ''), 'delivery')) <> 'delivery' THEN
    RAISE EXCEPTION 'STAGE_NOT_FOR_ORDER' USING ERRCODE = 'P0001';
  END IF;
  v_stage := upper(COALESCE(NULLIF(btrim(v_order.fulfillment_status), ''), 'ON_HOLD'));
  IF lower(COALESCE(v_order.status, '')) IN ('cancelled', 'canceled', 'refunded', 'voided', 'failed')
     OR v_stage IN ('CANCELLED', 'CANCELED') THEN
    RAISE EXCEPTION 'ORDER_CANCELLED' USING ERRCODE = 'P0001';
  END IF;
  IF lower(COALESCE(v_order.status, '')) IN ('draft', 'completed', 'delivered', 'picked_up', 'returned')
     OR v_stage IN ('COMPLETED', 'DELIVERED', 'PICKED_UP', 'RETURNED') THEN
    RAISE EXCEPTION 'ORDER_CLOSED' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.order_parcels
    (brand_id, order_id, number, carrier, tracking_number, tracking_url, request_id, created_by)
  VALUES (
    v_order.brand_id, v_order.id,
    (SELECT COALESCE(max(number), 0) + 1 FROM public.order_parcels WHERE order_id = v_order.id),
    v_carrier, v_tracking, v_url, p_request_id, auth.uid())
  RETURNING * INTO v_parcel;

  FOR v_line IN SELECT value FROM jsonb_array_elements(p_lines) ORDER BY value->>'order_item_id' LOOP
    v_quantity := (v_line->>'quantity')::integer;
    SELECT * INTO v_item FROM public.order_items
     WHERE id = (v_line->>'order_item_id')::uuid AND order_id = v_order.id AND brand_id = v_order.brand_id FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'ORDER_ITEM_NOT_FOUND' USING ERRCODE = 'P0001';
    END IF;
    SELECT v_item.quantity - COALESCE(sum(l.quantity), 0) INTO v_left
      FROM public.order_parcel_lines l WHERE l.order_item_id = v_item.id;
    IF v_quantity IS NULL OR v_left IS NULL OR v_quantity < 1 OR v_quantity > v_left THEN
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
  v_order public.orders%ROWTYPE;
BEGIN
  -- All parcel changes and stage changes lock the parent order first.
  SELECT * INTO v_order FROM public.orders
    WHERE id = (SELECT order_id FROM public.order_parcels WHERE id = p_parcel_id) FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'PARCEL_NOT_FOUND' USING ERRCODE = 'P0001';
  END IF;
  IF NOT COALESCE(public.can_access_brand(v_order.brand_id), false)
     OR NOT (COALESCE(public.is_admin(), false)
             OR COALESCE(public.has_permission('manage_orders'), false)) THEN
    RAISE EXCEPTION 'NOT_AUTHORIZED' USING ERRCODE = 'P0001';
  END IF;
  SELECT * INTO v_parcel FROM public.order_parcels
    WHERE id = p_parcel_id AND order_id = v_order.id AND brand_id = v_order.brand_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'PARCEL_NOT_FOUND' USING ERRCODE = 'P0001';
  END IF;
  IF lower(COALESCE(NULLIF(btrim(v_order.fulfillment_method), ''), 'delivery')) <> 'delivery'
     OR lower(COALESCE(v_order.status, '')) IN (
      'draft', 'cancelled', 'canceled', 'refunded', 'voided', 'failed', 'shipped',
      'completed', 'delivered', 'picked_up', 'returned')
     OR upper(COALESCE(v_order.fulfillment_status, '')) IN (
      'CANCELLED', 'CANCELED', 'SHIPPED', 'OUT_FOR_DELIVERY', 'READY_FOR_DELIVERY',
      'DELIVERY_FAILED', 'COMPLETED', 'DELIVERED', 'PICKED_UP', 'RETURNED') THEN
    RAISE EXCEPTION 'PARCEL_ORDER_DISPATCHED' USING ERRCODE = 'P0001';
  END IF;
  IF v_parcel.request_id IS NOT NULL THEN
    INSERT INTO public.order_parcel_removed_requests (request_id, order_id)
      VALUES (v_parcel.request_id, v_order.id) ON CONFLICT DO NOTHING;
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


-- Only the explicit parcel workflow requires complete allocation; local delivery without a
-- carrier continues to use set_order_stage. The same stage RPC owns payment and stock gates.
CREATE OR REPLACE FUNCTION public.advance_order_after_parcels(p_order_id uuid, p_expected_stage text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
  v_order public.orders%ROWTYPE;
  v_stage text;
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
  v_stage := upper(COALESCE(NULLIF(btrim(v_order.fulfillment_status), ''), 'ON_HOLD'));
  IF v_stage IS DISTINCT FROM upper(COALESCE(NULLIF(btrim(p_expected_stage), ''), 'ON_HOLD'))
     OR v_stage IN ('CANCELLED', 'CANCELED', 'SHIPPED', 'OUT_FOR_DELIVERY', 'READY_FOR_DELIVERY',
                    'DELIVERY_FAILED', 'COMPLETED', 'DELIVERED', 'PICKED_UP', 'RETURNED')
     OR lower(COALESCE(v_order.status, '')) IN ('draft', 'cancelled', 'canceled', 'refunded',
          'voided', 'failed', 'shipped', 'completed', 'delivered', 'picked_up', 'returned')
     OR lower(COALESCE(NULLIF(btrim(v_order.fulfillment_method), ''), 'delivery')) <> 'delivery' THEN
    RAISE EXCEPTION 'PARCEL_STAGE_CHANGED' USING ERRCODE = 'P0001';
  END IF;

  PERFORM 1 FROM public.order_items WHERE order_id = p_order_id ORDER BY id FOR UPDATE;
  IF NOT FOUND
     OR NOT EXISTS (SELECT 1 FROM public.order_parcels WHERE order_id = p_order_id)
     OR EXISTS (
       SELECT 1 FROM public.order_items i WHERE i.order_id = p_order_id
         AND (i.brand_id IS DISTINCT FROM v_order.brand_id OR i.quantity IS NULL OR i.quantity < 1
          OR i.quantity <> COALESCE((
             SELECT sum(l.quantity) FROM public.order_parcel_lines l
             JOIN public.order_parcels p ON p.id = l.parcel_id
             WHERE l.order_item_id = i.id AND p.order_id = p_order_id
               AND p.brand_id = v_order.brand_id
          ), 0)
          OR EXISTS (
             SELECT 1 FROM public.order_parcel_lines l JOIN public.order_parcels p ON p.id = l.parcel_id
             WHERE l.order_item_id = i.id AND (p.order_id <> p_order_id OR p.brand_id <> v_order.brand_id)
          ))
     )
     OR EXISTS (
       SELECT 1 FROM public.order_parcels p WHERE p.order_id = p_order_id
         AND (p.brand_id IS DISTINCT FROM v_order.brand_id
           OR NOT EXISTS (SELECT 1 FROM public.order_parcel_lines l WHERE l.parcel_id = p.id)
           OR EXISTS (
             SELECT 1 FROM public.order_parcel_lines l JOIN public.order_items i ON i.id = l.order_item_id
             WHERE l.parcel_id = p.id AND i.order_id IS DISTINCT FROM p_order_id
           ))
     ) THEN
    RAISE EXCEPTION 'PARCEL_ALLOCATION_INCOMPLETE' USING ERRCODE = 'P0001';
  END IF;
  RETURN public.set_order_stage(p_order_id, 'SHIPPED', '{}'::jsonb);
END;
$function$;
REVOKE ALL ON FUNCTION public.advance_order_after_parcels(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.advance_order_after_parcels(uuid, text) TO authenticated, service_role;

-- An order edit must not silently erase dispatch history (the parcel-line FK cascades).
-- Ordinary edits and whole-order deletion are preserved; only allocated pieces are protected.
CREATE OR REPLACE FUNCTION public.guard_allocated_order_item()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
  v_allocated bigint;
BEGIN
  SELECT COALESCE(sum(quantity), 0) INTO v_allocated
    FROM public.order_parcel_lines WHERE order_item_id = OLD.id;
  IF v_allocated > 0 AND EXISTS (SELECT 1 FROM public.orders WHERE id = OLD.order_id) THEN
    IF TG_OP = 'DELETE' THEN
      RAISE EXCEPTION 'PARCEL_LINE_ALLOCATED' USING ERRCODE = 'P0001';
    END IF;
    IF NEW.quantity IS NULL OR NEW.quantity < v_allocated
       OR NEW.order_id IS DISTINCT FROM OLD.order_id OR NEW.brand_id IS DISTINCT FROM OLD.brand_id
       OR NEW.product_id IS DISTINCT FROM OLD.product_id OR NEW.variant_id IS DISTINCT FROM OLD.variant_id THEN
      RAISE EXCEPTION 'PARCEL_LINE_ALLOCATED' USING ERRCODE = 'P0001';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.guard_allocated_order_item() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS guard_allocated_order_item ON public.order_items;
CREATE TRIGGER guard_allocated_order_item
  BEFORE DELETE OR UPDATE OF quantity, order_id, brand_id, product_id, variant_id ON public.order_items
  FOR EACH ROW EXECUTE FUNCTION public.guard_allocated_order_item();

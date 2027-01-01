-- A parcel's tracking is put right after it left. Since 20270114100000 a parcel is never taken off
-- once its order is on its way, which keeps what was sent, but a mistyped tracking number then
-- stayed wrong on the customer's page for good. The carrier, number and link can be corrected at
-- any time; the pieces, the parcel's number and the order's stage are not touched, and the order's
-- activity keeps what each was before.
CREATE OR REPLACE FUNCTION public.correct_order_parcel_tracking(
  p_parcel_id uuid,
  p_carrier text DEFAULT NULL,
  p_tracking_number text DEFAULT NULL,
  p_tracking_url text DEFAULT NULL
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
  v_order public.orders%ROWTYPE;
  v_parcel public.order_parcels%ROWTYPE;
  v_carrier text := NULLIF(btrim(COALESCE(p_carrier, '')), '');
  v_tracking text := NULLIF(btrim(COALESCE(p_tracking_number, '')), '');
  v_url text := NULLIF(btrim(COALESCE(p_tracking_url, '')), '');
BEGIN
  -- Every parcel change locks its order first.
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
  IF char_length(COALESCE(v_carrier, '')) > 60 OR char_length(COALESCE(v_tracking, '')) > 80 THEN
    RAISE EXCEPTION 'VALUE_TOO_LONG' USING ERRCODE = 'P0001';
  END IF;
  IF v_url IS NOT NULL AND (char_length(v_url) > 500 OR v_url !~ '^https://[^\s]+$') THEN
    RAISE EXCEPTION 'INVALID_LINK' USING ERRCODE = 'P0001';
  END IF;
  IF v_parcel.carrier IS NOT DISTINCT FROM v_carrier
     AND v_parcel.tracking_number IS NOT DISTINCT FROM v_tracking
     AND v_parcel.tracking_url IS NOT DISTINCT FROM v_url THEN
    RETURN;
  END IF;

  UPDATE public.order_parcels
     SET carrier = v_carrier, tracking_number = v_tracking, tracking_url = v_url
   WHERE id = v_parcel.id;
  INSERT INTO public.activity_logs (user_id, brand_id, order_id, action, message_en, message_ar, metadata)
  VALUES (auth.uid(), v_order.brand_id, v_order.id, 'parcel_tracking_corrected',
    'Tracking of parcel ' || v_parcel.number || ' corrected' || COALESCE(' (' || v_tracking || ')', ''),
    'صُحّح تتبّع الطرد ' || v_parcel.number || COALESCE(' (' || v_tracking || ')', ''),
    jsonb_build_object('parcel_id', v_parcel.id, 'number', v_parcel.number,
      'from', jsonb_build_object('carrier', v_parcel.carrier,
        'tracking_number', v_parcel.tracking_number, 'tracking_url', v_parcel.tracking_url),
      'to', jsonb_build_object('carrier', v_carrier, 'tracking_number', v_tracking,
        'tracking_url', v_url)));
END;
$function$;

REVOKE ALL ON FUNCTION public.correct_order_parcel_tracking(uuid, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.correct_order_parcel_tracking(uuid, text, text, text) TO authenticated, service_role;

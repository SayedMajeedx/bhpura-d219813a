-- One customer, one phone, one country of the store's own.
--
-- 1. A phone was kept and compared as it was typed: "39955508" and "973 3995 5508" were two
--    customers, with their orders, points and measurements split between them. `canonical_phone`
--    gives the one form kept (digits with the country's code, `phoneDigits` in src/lib/phone.ts
--    is its twin), written by the row rules of customers and carts and used by the order builder.
-- 2. `merge_customers` makes one customer of two that were already split.
-- 3. A shopper's "keep me updated with offers" at checkout was kept on the cart alone; it is now
--    kept on the customer, and the yeses already given are put on theirs.
-- 4. `business_settings.store_country`: the store's own country (Bahrain until it says otherwise),
--    read wherever "local" was written as Bahrain: the delivery fee, the advance rules and the
--    offers for local delivery.

ALTER TABLE public.business_settings
  ADD COLUMN IF NOT EXISTS store_country text NOT NULL DEFAULT 'BH';
ALTER TABLE public.business_settings DROP CONSTRAINT IF EXISTS business_settings_store_country_check;
ALTER TABLE public.business_settings
  ADD CONSTRAINT business_settings_store_country_check CHECK (store_country ~ '^[A-Z]{2}$');
COMMENT ON COLUMN public.business_settings.store_country IS
  'The store''s own country (ISO code): what counts as local delivery, and the code of a phone typed without one.';

CREATE OR REPLACE FUNCTION public.store_home_country(p_brand_id uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
  SELECT COALESCE((SELECT s.store_country FROM public.business_settings s WHERE s.brand_id = p_brand_id), 'BH')
$function$;
REVOKE ALL ON FUNCTION public.store_home_country(uuid) FROM PUBLIC, anon, authenticated;

-- The country an offer is worked out for: none for the store's own (every offer reads that as
-- local), and never "BH", which the offers' rule reads as local too, for a store elsewhere.
CREATE OR REPLACE FUNCTION public.offer_country(p_brand_id uuid, p_country text)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
  SELECT CASE
    WHEN c.code IS NULL OR c.code = public.store_home_country(p_brand_id) THEN NULL
    WHEN c.code = 'BH' THEN 'ABROAD'
    ELSE c.code END
  FROM (SELECT NULLIF(upper(btrim(COALESCE(p_country, ''))), '') AS code) c
$function$;
REVOKE ALL ON FUNCTION public.offer_country(uuid, text) FROM PUBLIC, anon, authenticated;

-- A phone in the one form it is kept in. The twin of `phoneDigits` (src/lib/phone.ts), run against
-- it by tests/customer-identity-migration.test.ts: change the two together.
CREATE OR REPLACE FUNCTION public.canonical_phone(p_value text, p_home text DEFAULT 'BH')
RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path TO 'public' AS $function$
DECLARE
  -- country, its code, how many digits follow it
  v_countries constant text[] := ARRAY[
    'BH:973:8', 'SA:966:9', 'AE:971:9,8', 'KW:965:8', 'QA:974:8', 'OM:968:8', 'EG:20:10,9',
    'JO:962:9,8', 'LB:961:8,7', 'IQ:964:10,9', 'MA:212:9', 'TN:216:8', 'DZ:213:9,8', 'TR:90:10',
    'GB:44:10,9', 'US:1:10', 'FR:33:9', 'DE:49:11,10,9,8,7', 'IT:39:10,9,11', 'ES:34:9',
    'NL:31:9', 'CH:41:9', 'IN:91:10', 'PK:92:10,9', 'AU:61:9'];
  v_text text := btrim(translate(COALESCE(p_value, ''),
    '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'));
  v_digits text := regexp_replace(v_text, '\D', '', 'g');
  v_international boolean := left(v_text, 1) = '+';
  v_dial text := '973';
  v_lengths text[] := ARRAY['8'];
  v_country text;
  v_rest text;
BEGIN
  IF v_digits = '' THEN RETURN NULL; END IF;
  IF NOT v_international AND left(v_digits, 2) = '00' THEN
    v_international := true;
    v_digits := substr(v_digits, 3);
  END IF;

  IF NOT v_international THEN
    v_digits := regexp_replace(v_digits, '^0+', '');
    FOREACH v_country IN ARRAY v_countries LOOP
      IF split_part(v_country, ':', 1) = COALESCE(p_home, 'BH') THEN
        v_dial := split_part(v_country, ':', 2);
        v_lengths := string_to_array(split_part(v_country, ':', 3), ',');
      END IF;
    END LOOP;
    IF length(v_digits)::text = ANY (v_lengths) THEN
      IF length(v_digits) > 10 THEN
        FOREACH v_country IN ARRAY v_countries LOOP
          IF left(v_digits, length(split_part(v_country, ':', 2))) = split_part(v_country, ':', 2)
             AND (length(v_digits) - length(split_part(v_country, ':', 2)))::text
                 = ANY (string_to_array(split_part(v_country, ':', 3), ',')) THEN
            RETURN v_digits;
          END IF;
        END LOOP;
      END IF;
      RETURN v_dial || v_digits;
    END IF;
    IF length(v_digits) = 9 AND left(v_digits, 1) = '5' THEN RETURN '966' || v_digits; END IF;
    IF length(v_digits) = 8 THEN
      RETURN CASE WHEN '8' = ANY (v_lengths) THEN v_dial ELSE '973' END || v_digits;
    END IF;
  END IF;

  -- "+966 0512345678": the zero dialled at home does not follow a country's code (Italy aside).
  FOREACH v_country IN ARRAY v_countries LOOP
    v_dial := split_part(v_country, ':', 2);
    IF split_part(v_country, ':', 1) <> 'IT' AND left(v_digits, length(v_dial) + 1) = v_dial || '0' THEN
      v_rest := substr(v_digits, length(v_dial) + 2);
      IF length(v_rest)::text = ANY (string_to_array(split_part(v_country, ':', 3), ',')) THEN
        RETURN v_dial || v_rest;
      END IF;
      EXIT;
    END IF;
  END LOOP;
  RETURN NULLIF(v_digits, '');
END;
$function$;

-- The older name, still called when a shopper's account is linked to their customer.
CREATE OR REPLACE FUNCTION public.normalize_customer_phone(p_value text)
RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path TO 'public', 'pg_temp' AS $function$
  SELECT public.canonical_phone(p_value, 'BH')
$function$;

CREATE OR REPLACE FUNCTION public.normalize_customer_identity_row()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN
  NEW.email := public.normalize_customer_email(NEW.email);
  NEW.phone := public.canonical_phone(NEW.phone, public.store_home_country(NEW.brand_id));
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.normalize_customer_identity_row() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.normalize_cart_phone_row()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN
  NEW.guest_phone := public.canonical_phone(NEW.guest_phone, public.store_home_country(NEW.brand_id));
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.normalize_cart_phone_row() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_abandoned_carts_phone ON public.abandoned_carts;
CREATE TRIGGER trg_abandoned_carts_phone
  BEFORE INSERT OR UPDATE OF guest_phone ON public.abandoned_carts
  FOR EACH ROW EXECUTE FUNCTION public.normalize_cart_phone_row();

-- The numbers already kept, in the same form.
UPDATE public.customers SET phone = phone
 WHERE phone IS NOT NULL
   AND phone IS DISTINCT FROM public.canonical_phone(phone, public.store_home_country(brand_id));
UPDATE public.abandoned_carts SET guest_phone = guest_phone
 WHERE guest_phone IS NOT NULL
   AND guest_phone IS DISTINCT FROM public.canonical_phone(guest_phone, public.store_home_country(brand_id));

-- A shopper's answer to "keep me updated with offers". Only a yes is written: an unticked box is
-- no answer, and a customer who agreed before has not taken it back by leaving it alone.
CREATE OR REPLACE FUNCTION public.record_order_marketing_consent(p_order_id uuid, p_answer text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN
  IF lower(COALESCE(p_answer, '')) <> 'true' THEN RETURN; END IF;
  UPDATE public.customers c
     SET marketing_consent = true, opted_out_at = NULL
    FROM public.orders o
   WHERE o.id = p_order_id AND o.channel = 'storefront' AND c.id = o.customer_id;
END;
$function$;
REVOKE ALL ON FUNCTION public.record_order_marketing_consent(uuid, text) FROM PUBLIC, anon, authenticated;

-- The yeses already given, on carts that became orders. One who asked to stop stays stopped.
UPDATE public.customers c
   SET marketing_consent = true
  FROM public.abandoned_carts a
  JOIN public.orders o ON o.id = a.recovered_order_id
 WHERE a.marketing_consent AND o.customer_id = c.id AND a.brand_id = c.brand_id
   AND c.opted_out_at IS NULL AND NOT c.marketing_consent;


-- The live order builder with three statements changed.
CREATE OR REPLACE FUNCTION public.place_storefront_order(p_brand_slug text, p_customer jsonb, p_items jsonb, p_payment_method text, p_notes text DEFAULT NULL::text, p_fulfillment text DEFAULT 'delivery'::text, p_branch_id uuid DEFAULT NULL::uuid, p_digital_channel text DEFAULT NULL::text, p_digital_contact text DEFAULT NULL::text, p_promo_code text DEFAULT NULL::text, p_benefit_receipt_id uuid DEFAULT NULL::uuid, p_shipping_fee numeric DEFAULT NULL::numeric, p_shipping_zone text DEFAULT NULL::text, p_idempotency_key text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_brand_id uuid;
  v_receipt public.pending_benefit_receipts%ROWTYPE;
  v_result jsonb;
  v_order_id uuid;
  v_order public.orders%ROWTYPE;
  v_tax_rate numeric;
  v_vat_inclusive boolean;
  v_shipping_fee numeric;
  v_tax_amount numeric;
  v_taxable numeric;
  v_total numeric;
  v_invoice_number integer;
  v_email_token uuid;
  v_quantity integer;
  v_computed_fee numeric;
  -- ADDED (20261027100000)
  v_offers jsonb;

  -- Payload Fingerprint Variables
  v_current_hash text;
  v_claim public.idempotency_claims%ROWTYPE;
BEGIN
  -- Strict validation of client-supplied shipping fee
  IF p_shipping_fee IS NOT NULL AND p_shipping_fee < 0 THEN
    RAISE EXCEPTION 'INVALID_SHIPPING_FEE';
  END IF;

  SELECT id INTO v_brand_id
  FROM public.brands
  WHERE slug = p_brand_slug AND is_active = true;
  IF v_brand_id IS NULL THEN RAISE EXCEPTION 'BRAND_NOT_FOUND'; END IF;

  -- Compute fingerprint of incoming parameters to lock payload integrity
  v_current_hash := md5(
    COALESCE(p_customer::text, '') ||
    COALESCE(p_items::text, '') ||
    COALESCE(p_payment_method, '') ||
    COALESCE(p_notes, '') ||
    COALESCE(p_fulfillment, '')
  );

  -- 1. Claims Serialization Guard: Grab the lock before doing ANY side-effects
  IF p_idempotency_key IS NOT NULL THEN
    BEGIN
      -- Attempt to claim this key instantly
      INSERT INTO public.idempotency_claims (brand_id, idempotency_key, request_hash)
      VALUES (v_brand_id, p_idempotency_key, v_current_hash);

    EXCEPTION WHEN unique_violation THEN
      -- Key is already locked or completed! Re-query the row and obtain a FOR UPDATE lock.
      SELECT * INTO v_claim
      FROM public.idempotency_claims
      WHERE brand_id = v_brand_id AND idempotency_key = p_idempotency_key
      FOR UPDATE;

      -- Verify Request Integrity: Block hijacking / different cart payload reuse
      IF v_claim.request_hash IS DISTINCT FROM v_current_hash THEN
        RAISE EXCEPTION 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD';
      END IF;

      -- If the winner transaction committed successfully, cleanly return their completed receipt data
      IF v_claim.order_id IS NOT NULL THEN
        SELECT id, invoice_number, total, shipping, tax_amount, confirmation_email_token
        INTO v_order_id, v_invoice_number, v_total, v_shipping_fee, v_tax_amount, v_email_token
        FROM public.orders
        WHERE id = v_claim.order_id;

        RETURN jsonb_build_object(
          'success', true,
          'order_id', v_order_id,
          'invoice_number', v_invoice_number,
          'total', v_total,
          'shipping', v_shipping_fee,
          'tax_amount', v_tax_amount,
          'confirmation_email_token', v_email_token
        );
      ELSE
        -- The winning transaction rolled back. We now own the active claim lock and can proceed to place the order ourselves!
        UPDATE public.idempotency_claims
        SET request_hash = v_current_hash
        WHERE brand_id = v_brand_id AND idempotency_key = p_idempotency_key;
      END IF;
    END;
  END IF;

  -- 2. From here on, execution is completely serialized and locked
  IF p_payment_method = 'benefit' THEN
    IF p_benefit_receipt_id IS NULL THEN RAISE EXCEPTION 'BENEFIT_RECEIPT_REQUIRED'; END IF;
    SELECT * INTO v_receipt
    FROM public.pending_benefit_receipts
    WHERE id = p_benefit_receipt_id
      AND brand_id = v_brand_id
      AND uploaded_at IS NOT NULL
      AND consumed_at IS NULL
      AND expires_at > now()
    FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'BENEFIT_RECEIPT_INVALID'; END IF;
  ELSIF p_benefit_receipt_id IS NOT NULL THEN
    RAISE EXCEPTION 'UNEXPECTED_BENEFIT_RECEIPT';
  END IF;

  -- ADDED (20270109100000): the phone in its one form, so a returning shopper is the customer they
  -- already are however they typed it (the core matches a customer by phone exactly).
  p_customer := p_customer || jsonb_build_object(
    'phone', public.canonical_phone(p_customer ->> 'phone', public.store_home_country(v_brand_id)));

  v_result := public.place_storefront_order_core(
    p_brand_slug, p_customer, p_items, p_payment_method, p_notes,
    p_fulfillment, p_branch_id, p_digital_channel, p_digital_contact, p_promo_code
  );
  v_order_id := (v_result->>'order_id')::uuid;

  IF p_payment_method = 'benefit' THEN
    UPDATE public.orders
    SET status = 'pending_verification',
        payment_status = 'unpaid',
        benefit_receipt_url = v_receipt.public_url,
        benefit_receipt_key = v_receipt.object_key
    WHERE id = v_order_id AND brand_id = v_brand_id;

    UPDATE public.pending_benefit_receipts
    SET consumed_at = now()
    WHERE id = v_receipt.id;
  END IF;

  -- Authoritatively apply VAT inclusive/exclusive configurations and custom shipping zone fees
  SELECT * INTO v_order FROM public.orders WHERE id = v_order_id FOR UPDATE;

  SELECT COALESCE(default_tax_rate, 10.0), COALESCE(vat_inclusive, false) INTO v_tax_rate, v_vat_inclusive
  FROM public.business_settings WHERE brand_id = v_brand_id;

  -- The delivery fee is the store's (bug #36): worked out here from its
  -- delivery settings, the destination the shopper chose (a shipping zone id
  -- and country in p_customer) and the order's quantity. A browser's fee is
  -- kept only when it is higher (an older checkout that sends no zone yet).
  IF p_fulfillment = 'delivery' THEN
    SELECT COALESCE(sum(quantity), 0)::integer INTO v_quantity
      FROM public.order_items WHERE order_id = v_order_id;
    v_computed_fee := public.storefront_delivery_fee(
      v_brand_id,
      NULLIF(btrim(p_customer ->> 'shipping_zone_id'), ''),
      NULLIF(upper(btrim(p_customer ->> 'country_code')), ''),
      v_quantity
    );
    v_shipping_fee := GREATEST(v_computed_fee, COALESCE(p_shipping_fee, 0));

    -- A signed-in member whose loyalty tier has free shipping pays none
    -- (bug #37). Only the member's own account counts: a guest who types a
    -- member's phone or email does not get it.
    IF auth.uid() IS NOT NULL AND EXISTS (
      SELECT 1
        FROM public.orders o
        JOIN public.customers c
          ON c.id = o.customer_id AND c.auth_user_id = auth.uid()
        JOIN public.loyalty_accounts la
          ON la.brand_id = v_brand_id AND la.customer_id = c.id
        JOIN public.brand_loyalty_tiers t
          ON t.brand_id = v_brand_id AND t.tier_key = la.current_tier_key AND t.free_shipping
        JOIN public.brand_loyalty_programs lp
          ON lp.brand_id = v_brand_id AND lp.is_enabled
       WHERE o.id = v_order_id
    ) THEN
      v_shipping_fee := 0;
    END IF;
  ELSE
    v_shipping_fee := 0;
  END IF;

  -- ADDED (20261027100000): the store's automatic offers, worked out from the order's own lines
  -- against its promo code; a free-delivery offer waives the fee. The order's discount is read
  -- again for the tax below.
  v_offers := public.apply_store_offers(
    v_order_id, p_fulfillment,
    -- CHANGED (20270109100000): an offer's "local" is the store's own country.
    public.offer_country(v_brand_id, p_customer ->> 'country_code')
  );
  IF COALESCE((v_offers ->> 'free_delivery')::boolean, false) THEN
    v_shipping_fee := 0;
  END IF;
  -- ADDED (20261202100000): a gift order's details and its message card, at the store's own
  -- price, written after the code and the offers (neither reaches it) and before the tax, which
  -- the order's subtotal is read again for.
  PERFORM public.apply_order_gift(v_order_id, p_customer -> 'gift');
  SELECT * INTO v_order FROM public.orders WHERE id = v_order_id;

  v_taxable := greatest(0, v_order.subtotal - v_order.discount);

  IF v_vat_inclusive THEN
    v_tax_amount := v_taxable - (v_taxable / (1 + (v_tax_rate / 100)));
    v_total := v_taxable + v_shipping_fee;
  ELSE
    v_tax_amount := (v_taxable * v_tax_rate) / 100;
    v_total := v_taxable + v_tax_amount + v_shipping_fee;
  END IF;

  -- Apply final calculations
  UPDATE public.orders
  SET shipping = v_shipping_fee,
      tax_rate = v_tax_rate,
      tax_amount = v_tax_amount,
      total = v_total,
      idempotency_key = p_idempotency_key,
      request_hash = v_current_hash,
      advance_rules = CASE
        WHEN advance_rules IS NOT NULL
          AND lower(COALESCE(p_customer ->> 'pay_in_full', '')) = 'true'
          AND COALESCE(
            (SELECT s.advance_allow_full_payment FROM public.business_settings s WHERE s.brand_id = v_brand_id),
            true)
        THEN public.advance_full_payment_rules()
        ELSE advance_rules
      END,
      destination_country = CASE
        WHEN p_fulfillment = 'delivery' THEN NULLIF(upper(btrim(p_customer ->> 'country_code')), '')
        ELSE NULL
      END,
      delivery_address_snapshot = CASE
        WHEN p_shipping_zone IS NOT NULL THEN COALESCE(delivery_address_snapshot, '{}'::jsonb) || jsonb_build_object('shipping_zone', p_shipping_zone)
        ELSE delivery_address_snapshot
      END
  WHERE id = v_order_id;

  -- ADDED (20261014130000): collected at a partner's shop. The order names the partner and its
  -- ready pieces come from it; refused (PICKUP_PARTNER_UNAVAILABLE) when the partner does not take
  -- pickups or does not hold every piece.
  IF p_fulfillment = 'pickup' AND NULLIF(btrim(COALESCE(p_customer ->> 'pickup_partner_id', '')), '') IS NOT NULL THEN
    PERFORM public.assign_order_pickup_partner(v_order_id, (p_customer ->> 'pickup_partner_id')::uuid);
  END IF;

  -- ADDED (20261024140000): the day, and the time window, the shopper picked for the order,
  -- checked against the store's delivery schedule; refused (DELIVERY_TIME_UNAVAILABLE) when the
  -- store does not offer it.
  IF NULLIF(btrim(COALESCE(p_customer ->> 'requested_date', '')), '') IS NOT NULL THEN
    PERFORM public.set_order_requested_time(
      v_order_id, p_customer ->> 'requested_date', p_customer ->> 'requested_slot'
    );
  END IF;

  -- ADDED (20261109100000): the language the shopper ordered in, so the order's emails (placed,
  -- payment approved, delivered) speak it; every one went out in English.
  PERFORM public.set_order_language(v_order_id, p_customer ->> 'lang');

  -- ADDED (20270109100000): the shopper ticked "keep me updated with offers": kept on the
  -- customer. It was kept on the cart alone, so no store could reach anyone who had agreed.
  PERFORM public.record_order_marketing_consent(v_order_id, p_customer ->> 'marketing_consent');

  -- 3. Link the successfully completed order to our claim record to unblock any waiting parallel queries
  IF p_idempotency_key IS NOT NULL THEN
    UPDATE public.idempotency_claims
    SET order_id = v_order_id
    WHERE brand_id = v_brand_id AND idempotency_key = p_idempotency_key;
  END IF;

  -- Reload the capability from the authoritative order row.
  SELECT confirmation_email_token
  INTO v_email_token
  FROM public.orders
  WHERE id = v_order_id AND brand_id = v_brand_id;

  v_result := v_result || jsonb_build_object(
    'total', v_total,
    'shipping', v_shipping_fee,
    'tax_amount', v_tax_amount,
    'confirmation_email_token', v_email_token,
    -- ADDED (20261027100000)
    'discount', v_order.discount,
    'promo_code', v_order.promo_code,
    'offers', COALESCE(v_offers -> 'applied', '[]'::jsonb)
  );

  RETURN v_result;
END;
$function$;

-- The live rules with "Bahrain" read as the store's own country.
CREATE OR REPLACE FUNCTION public.storefront_delivery_fee(p_brand_id uuid, p_zone_id text, p_country_code text, p_quantity integer)
 RETURNS numeric
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_local numeric;
  v_zones jsonb;
  v_zone jsonb;
  v_fee numeric;
  v_qty integer := GREATEST(1, COALESCE(p_quantity, 1));
  v_bundle integer;
BEGIN
  SELECT GREATEST(0, COALESCE(delivery_fee, 0)),
         CASE WHEN jsonb_typeof(shipping_zones) = 'array' THEN shipping_zones ELSE '[]'::jsonb END
    INTO v_local, v_zones
    FROM public.business_settings
   WHERE brand_id = p_brand_id;

  -- The zone chosen, when it serves the country (or lists no countries).
  IF p_zone_id IS NOT NULL THEN
    SELECT z INTO v_zone
      FROM jsonb_array_elements(COALESCE(v_zones, '[]'::jsonb)) AS z
     WHERE z ->> 'id' = p_zone_id
       AND (
         p_country_code IS NULL
         OR jsonb_typeof(z -> 'countries') IS DISTINCT FROM 'array'
         OR jsonb_array_length(z -> 'countries') = 0
         OR (z -> 'countries') ? p_country_code
         OR (z -> 'countries') ? '*'
         OR (z -> 'countries') ? 'ALL'
       )
     LIMIT 1;
  END IF;

  -- Else the zone serving the country (a direct match before a wildcard).
  IF v_zone IS NULL AND p_country_code IS NOT NULL AND p_country_code <> public.store_home_country(p_brand_id) THEN
    SELECT z INTO v_zone
      FROM jsonb_array_elements(COALESCE(v_zones, '[]'::jsonb)) AS z
     WHERE jsonb_typeof(z -> 'countries') = 'array'
       AND ((z -> 'countries') ? p_country_code
            OR (z -> 'countries') ? '*'
            OR (z -> 'countries') ? 'ALL')
     ORDER BY ((z -> 'countries') ? p_country_code) DESC
     LIMIT 1;
  END IF;

  IF v_zone IS NULL THEN
    RETURN COALESCE(v_local, 0);
  END IF;

  v_fee := GREATEST(0, COALESCE(NULLIF(v_zone ->> 'fee', '')::numeric, 0));
  CASE COALESCE(v_zone ->> 'pricing_type', 'flat')
    WHEN 'per_piece' THEN
      v_bundle := GREATEST(1, COALESCE(round(NULLIF(v_zone ->> 'bundle_size', '')::numeric)::integer, 1));
      IF v_bundle = 1 THEN
        RETURN v_fee * v_qty;
      END IF;
      RETURN GREATEST(1, ceil(v_qty::numeric / v_bundle)) * v_fee;
    WHEN 'bundle' THEN
      v_bundle := GREATEST(1, COALESCE(round(NULLIF(v_zone ->> 'bundle_size', '')::numeric)::integer, 2));
      RETURN GREATEST(1, ceil(v_qty::numeric / v_bundle)) * v_fee;
    ELSE
      RETURN v_fee;
  END CASE;
END;
$function$;

CREATE OR REPLACE FUNCTION public.advance_rules_due(p_order_id uuid, p_rules jsonb)
 RETURNS numeric
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  o public.orders%ROWTYPE;
  n integer := COALESCE(jsonb_array_length(p_rules), 0);
  v_lines numeric;
  v_items numeric;
  v_basis numeric[];
  v_hit boolean[];
  v_fee_taken boolean := false;
  v_total numeric := 0;
  v_amount numeric;
  line record;
  r jsonb;
  i integer;
BEGIN
  SELECT * INTO o FROM public.orders WHERE id = p_order_id;
  IF NOT FOUND OR n = 0 OR COALESCE(o.total, 0) <= 0 THEN
    RETURN NULL;
  END IF;
  SELECT COALESCE(sum(line_total), 0) INTO v_lines FROM public.order_items WHERE order_id = o.id;
  -- The order without its delivery fee: discounts and tax are spread over the lines.
  v_items := GREATEST(o.total - COALESCE(o.shipping, 0), 0);
  v_basis := array_fill(0::numeric, ARRAY[n]);
  v_hit := array_fill(false, ARRAY[n]);

  FOR line IN
    SELECT oi.line_total, oi.location, oi.product_id, p.category
      FROM public.order_items oi
      LEFT JOIN public.products p ON p.id = oi.product_id
     WHERE oi.order_id = o.id
     ORDER BY oi.id
  LOOP
    FOR i IN 1..n LOOP
      r := p_rules -> (i - 1);
      IF (jsonb_array_length(COALESCE(r -> 'fulfillment', '[]'::jsonb)) = 0
            OR (r -> 'fulfillment') ? o.fulfillment_method)
         AND ((r ->> 'min_total') IS NULL OR o.total >= (r ->> 'min_total')::numeric)
         AND ((r ->> 'max_total') IS NULL OR o.total <= (r ->> 'max_total')::numeric)
         AND (COALESCE(r ->> 'customer', 'any') = 'any'
              OR (r ->> 'customer' = 'returning') = COALESCE(o.advance_returning, false))
         AND (COALESCE(r ->> 'destination', 'any') = 'any'
              OR (r ->> 'destination' = 'local' AND COALESCE(o.destination_country, public.store_home_country(o.brand_id)) = public.store_home_country(o.brand_id))
              OR (r ->> 'destination' = 'abroad'
                  AND COALESCE(o.destination_country, public.store_home_country(o.brand_id)) <> public.store_home_country(o.brand_id)
                  AND (jsonb_array_length(COALESCE(r -> 'countries', '[]'::jsonb)) = 0
                       OR (r -> 'countries') ? o.destination_country)))
         AND ((r ->> 'made_to_order') IS NULL
              OR ((line.location = 'custom') = (r ->> 'made_to_order')::boolean))
         AND (jsonb_array_length(COALESCE(r -> 'product_ids', '[]'::jsonb)) = 0
              OR (line.product_id IS NOT NULL AND (r -> 'product_ids') ? line.product_id::text))
         AND (jsonb_array_length(COALESCE(r -> 'category_slugs', '[]'::jsonb)) = 0
              OR (line.category IS NOT NULL AND (r -> 'category_slugs') ? line.category))
      THEN
        v_hit[i] := true;
        IF v_lines > 0 THEN
          v_basis[i] := v_basis[i] + v_items * line.line_total / v_lines;
        END IF;
        EXIT;
      END IF;
    END LOOP;
  END LOOP;

  -- The delivery fee joins the first rule that asks for it and reached a line.
  IF COALESCE(o.shipping, 0) > 0 THEN
    FOR i IN 1..n LOOP
      IF v_hit[i] AND COALESCE((p_rules -> (i - 1) ->> 'include_fee')::boolean, false) AND NOT v_fee_taken THEN
        v_basis[i] := v_basis[i] + o.shipping;
        v_fee_taken := true;
      END IF;
    END LOOP;
  END IF;

  FOR i IN 1..n LOOP
    IF v_basis[i] > 0 THEN
      r := p_rules -> (i - 1);
      IF COALESCE(r ->> 'kind', 'percent') = 'fixed' THEN
        v_amount := LEAST((r ->> 'value')::numeric, v_basis[i]);
      ELSIF (r ->> 'value')::numeric >= 100 THEN
        v_amount := round(v_basis[i], 3);
      ELSE
        v_amount := ceil(v_basis[i] * (r ->> 'value')::numeric * 10 - 0.000000001) / 1000;
      END IF;
      IF (r ->> 'min') IS NOT NULL THEN
        v_amount := GREATEST(v_amount, LEAST((r ->> 'min')::numeric, v_basis[i]));
      END IF;
      IF (r ->> 'max') IS NOT NULL THEN
        v_amount := LEAST(v_amount, (r ->> 'max')::numeric);
      END IF;
      v_total := v_total + v_amount;
    END IF;
  END LOOP;

  IF v_total <= 0 THEN
    RETURN NULL;
  END IF;
  RETURN LEAST(o.total, v_total);
END;
$function$;

CREATE OR REPLACE FUNCTION public.storefront_offers_preview(p_brand_slug text, p_items jsonb, p_promo_code text DEFAULT NULL::text, p_fulfillment text DEFAULT 'delivery'::text, p_country text DEFAULT NULL::text, p_region text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_brand_id uuid;
  v_mode text;
  v_lines jsonb;
  v_items jsonb;
  v_subtotal numeric;
  v_promo jsonb;
  v_code numeric := 0;
BEGIN
  IF jsonb_typeof(COALESCE(p_items, '[]'::jsonb)) <> 'array'
     OR jsonb_array_length(COALESCE(p_items, '[]'::jsonb)) > 100 THEN
    RAISE EXCEPTION 'INVALID_ITEMS';
  END IF;

  SELECT b.id, COALESCE(s.offers_combine, 'best')
    INTO v_brand_id, v_mode
    FROM public.brands b
    LEFT JOIN public.business_settings s ON s.brand_id = b.id
   WHERE b.slug = p_brand_slug AND b.is_active;
  IF v_brand_id IS NULL THEN RAISE EXCEPTION 'BRAND_NOT_FOUND'; END IF;

  WITH asked AS (
    SELECT ord,
           NULLIF(i ->> 'variant_id', '')::uuid AS variant_id,
           least(greatest(COALESCE((i ->> 'quantity')::integer, 0), 0), 1000) AS quantity,
           round(greatest(COALESCE((i ->> 'line_total')::numeric, 0), 0), 3) AS line_total,
           -- ADDED (20261208100000): the shopper chose a ready size (the builder's own reading).
           COALESCE(i ->> 'tailored', 'true') <> 'false' AS tailored
      FROM jsonb_array_elements(COALESCE(p_items, '[]'::jsonb)) WITH ORDINALITY AS t(i, ord)
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'product_id', pv.product_id,
           'category', p.category,
           'quantity', a.quantity,
           'line_total', a.line_total,
           'on_sale', COALESCE(COALESCE(pv.original_price, 0) > pv.selling_price, false),
           -- ADDED (20261208100000): made to order as the order builder will write it.
           'made_to_order', COALESCE(p.is_made_to_order, false) AND a.tailored
         ) ORDER BY a.ord), '[]'::jsonb),
         COALESCE(jsonb_agg(jsonb_build_object('variant_id', a.variant_id, 'line_total', a.line_total)
           ORDER BY a.ord), '[]'::jsonb),
         COALESCE(sum(a.line_total), 0)
    INTO v_lines, v_items, v_subtotal
    FROM asked a
    JOIN public.product_variants pv ON pv.id = a.variant_id AND pv.brand_id = v_brand_id
    JOIN public.products p ON p.id = pv.product_id
   WHERE a.quantity > 0;

  IF NULLIF(btrim(COALESCE(p_promo_code, '')), '') IS NOT NULL THEN
    v_promo := public.validate_promo_code(p_brand_slug, p_promo_code, v_subtotal, v_items, NULL);
    IF COALESCE((v_promo ->> 'valid')::boolean, false) THEN
      v_code := COALESCE((v_promo ->> 'discount_amount')::numeric, 0);
    END IF;
  END IF;

  RETURN public.store_offers_outcome(
    public.store_offers_for_area(public.store_offers_live(v_brand_id, now()), left(p_region, 64),
      -- CHANGED (20270109100000): "local" is the store's own country.
      public.offer_country(v_brand_id, p_country)),
    v_lines, v_mode, v_code, p_fulfillment,
    public.offer_country(v_brand_id, p_country)
  ) || jsonb_build_object('subtotal', v_subtotal, 'mode', v_mode);
END;
$function$;

-- A shopper typing a number that has an account is offered to sign in, however it is typed.
CREATE OR REPLACE FUNCTION public.check_registered_customer_exists(p_brand_id uuid, p_email text, p_phone text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_exists boolean := false;
BEGIN
  -- Perform check within customers table (isolated from admin/staff profiles table)
  IF p_email IS NOT NULL AND NULLIF(trim(p_email), '') IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM public.customers
      WHERE brand_id = p_brand_id
        AND auth_user_id IS NOT NULL
        AND lower(email) = lower(trim(p_email))
    ) INTO v_exists;
  END IF;

  IF NOT v_exists AND p_phone IS NOT NULL AND NULLIF(trim(p_phone), '') IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM public.customers
      WHERE brand_id = p_brand_id
        AND auth_user_id IS NOT NULL
        -- Trim and extract digits for robust phone checking
        AND phone = public.canonical_phone(p_phone, public.store_home_country(p_brand_id))
    ) INTO v_exists;
  END IF;

  RETURN v_exists;
END;
$function$;

-- The storefront reads the store's country beside its other settings.
CREATE OR REPLACE VIEW public.brand_public_settings AS
 SELECT bs.brand_id,
    bs.business_name,
    bs.logo_url,
    bs.currency,
    bs.primary_color,
    bs.text_color,
    bs.background_color,
    bs.font_family,
    bs.font_url,
    bs.cod_enabled,
    bs.card_enabled,
    bs.benefit_enabled,
    bs.benefit_qr_url,
    bs.footer_note,
    bs.delivery_fee,
    bs.pickup_enabled,
    bs.delivery_enabled,
    bs.logo_size,
    bs.logo_align,
    bs.header_bg,
    bs.header_fg,
    bs.footer_bg,
    bs.footer_fg,
    bs.heading_color,
    bs.link_color,
    bs.btn_primary_bg,
    bs.btn_primary_fg,
    bs.btn_secondary_bg,
    bs.btn_secondary_fg,
    bs.btn_checkout_bg,
    bs.btn_checkout_fg,
    bs.pages,
    bs.whatsapp_enabled,
    bs.whatsapp_number,
    bs.socials,
    bs.favicon_url,
    bs.show_header_name,
    bs.show_hero_title,
    bs.show_hero_about,
    bs.show_footer_name,
    bs.storefront_font_en,
    bs.storefront_font_ar,
    bs.hero_title_size,
    bs.hero_title_color,
    bs.hero_title_align,
    bs.storefront_font_en_url,
    bs.storefront_font_ar_url,
    bs.hero_title_en,
    bs.hero_title_ar,
    bs.storefront_accent_color,
    bs.storefront_background_color,
    bs.storefront_text_color,
    bs.digital_delivery_enabled,
    bs.menu_bg,
    bs.menu_fg,
    bs.menu_title_en,
    bs.menu_title_ar,
    bs.menu_show_home,
    bs.menu_show_account,
    bs.menu_show_orders,
    bs.menu_show_pages,
    bs.home_promo_cards,
    bs.show_new_arrivals,
    bs.show_best_sellers,
    bs.new_arrivals_title_en,
    bs.new_arrivals_title_ar,
    bs.best_sellers_title_en,
    bs.best_sellers_title_ar,
    bs.announcement_enabled,
    bs.announcement_text_en,
    bs.announcement_text_ar,
    bs.announcement_bg,
    bs.announcement_fg,
    bs.announcement_bold,
    bs.announcement_italic,
    bs.announcement_dismissible,
    bs.announcement_scope,
    bs.announcement_audience,
    bs.global_sale_badges_enabled,
    bs.cart_drawer_checkout_bg,
    bs.cart_drawer_checkout_fg,
    bs.vat_inclusive,
    bs.shipping_zones,
    bs.storefront_loader_text_en,
    bs.storefront_loader_text_ar,
    bs.storefront_radius,
    bs.header_glass,
    bs.badge_accent,
    bs.secondary_banner_parallax_enabled,
    bs.secondary_banner_parallax_mobile_enabled,
    bs.secondary_banner_parallax_breakpoint,
    bs.trending_banner_background_url,
    bs.category_banner_background_url,
    bs.homepage_editorial_sections,
    bs.storefront_typography,
    bs.product_title_color,
    bs.price_color,
    bs.footer_logo_size,
    bs.trust_badges,
    bs.storefront_mode,
    bs.catalog_show_prices,
    bs.catalog_inquiry_message_en,
    bs.catalog_inquiry_message_ar,
    bs.store_vertical,
    bs.store_modules,
    bs.fit_profiles,
    bs.delivery_estimate_enabled,
    bs.delivery_estimate_ar,
    bs.delivery_estimate_en,
    bs.brand_palette,
    bs.invoice_inherit_brand_color,
    bs.invoice_inherit_brand_font,
    bs.storefront_design_version,
    bs.trust_bar_enabled,
    bs.trust_bar_position,
    bs.hero_overlay_strength,
    bs.hero_title_color_v2,
    bs.product_card_hover_image,
    bs.product_card_color_dots,
    bs.product_card_quick_add,
    bs.new_badge_days,
    bs.footer_layout,
    bs.footer_show_payment_methods,
    bs.newsletter_enabled,
    bs.newsletter_title_ar,
    bs.newsletter_title_en,
    bs.brand_story_enabled,
    bs.brand_story_image_url,
    bs.category_filters_enabled,
    bs.pdp_layout,
    bs.pdp_image_zoom,
    bs.social_proof_enabled,
    bs.recently_viewed_enabled,
    bs.motion_enabled,
    bs.quick_view_enabled,
    bs.back_in_stock_enabled,
    bs.fabric_care_ar,
    bs.fabric_care_en,
    bs.shipping_returns_ar,
    bs.shipping_returns_en,
    bs.business_hours_ar,
    bs.business_hours_en,
    bs.bundle_discount_percent,
    bs.hero_layout,
    bs.hero_height_desktop,
    bs.hero_aspect_mobile,
    bs.hero_show_arrows,
    bs.pdp_gallery_aspect_ratio,
    bs.hero_video_fit,
    bs.advance_payment_enabled,
    bs.advance_payment_percent,
    bs.advance_payment_scope,
    bs.storefront_banner_size,
    bs.delivery_estimate_tailored_ar,
    bs.delivery_estimate_tailored_en,
    bs.advance_allow_full_payment,
    bs.default_tax_rate,
    bs.product_card_aspect_ratio,
    bs.storefront_home_layout,
    bs.delivery_schedule,
    bs.orders_paused_until,
    bs.opening_hours,
    bs.order_number_prefix,
    bs.order_number_digits,
    bs.low_stock_threshold,
    bs.store_country
   FROM (business_settings bs
     JOIN brands b ON ((b.id = bs.brand_id)))
  WHERE (b.is_active = true);


-- An order that only changes hands in a merge earns nothing new: its points move with the account.
DROP TRIGGER IF EXISTS trg_orders_loyalty_follows_order ON public.orders;
CREATE TRIGGER trg_orders_loyalty_follows_order
  AFTER UPDATE ON public.orders FOR EACH ROW
  WHEN ((OLD.status IS DISTINCT FROM NEW.status
      OR OLD.payment_status IS DISTINCT FROM NEW.payment_status
      OR OLD.customer_id IS DISTINCT FROM NEW.customer_id)
    AND COALESCE(current_setting('boutq.merging_customers', true), '') <> 'on')
  EXECUTE FUNCTION public.orders_loyalty_follows_order();

-- Makes one customer of two: everything the second has goes to the first, and the second is gone.
-- Two people who each have an account are two people.
CREATE OR REPLACE FUNCTION public.merge_customers(p_keep uuid, p_remove uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
  k public.customers%ROWTYPE;
  r public.customers%ROWTYPE;
  v_keep_account uuid;
  v_gone_account public.loyalty_accounts%ROWTYPE;
  v_keep_fit public.customer_fit_passports%ROWTYPE;
  v_gone_fit public.customer_fit_passports%ROWTYPE;
  v_address record;
  v_orders integer;
BEGIN
  IF p_keep IS NULL OR p_remove IS NULL OR p_keep = p_remove THEN
    RAISE EXCEPTION 'MERGE_NEEDS_TWO_CUSTOMERS';
  END IF;
  -- Both rows in one order, so two merges cannot wait on each other.
  PERFORM 1 FROM public.customers WHERE id IN (p_keep, p_remove) ORDER BY id FOR UPDATE;
  SELECT * INTO k FROM public.customers WHERE id = p_keep;
  SELECT * INTO r FROM public.customers WHERE id = p_remove;
  IF k.id IS NULL OR r.id IS NULL OR k.brand_id IS DISTINCT FROM r.brand_id THEN
    RAISE EXCEPTION 'CUSTOMER_NOT_FOUND';
  END IF;
  IF NOT (public.can_access_brand(k.brand_id) AND public.has_permission('manage_customers')) THEN
    RAISE EXCEPTION 'NOT_ALLOWED' USING ERRCODE = '42501';
  END IF;
  IF k.auth_user_id IS NOT NULL AND r.auth_user_id IS NOT NULL THEN
    RAISE EXCEPTION 'BOTH_HAVE_ACCOUNTS';
  END IF;

  PERFORM set_config('boutq.merging_customers', 'on', true);

  -- Addresses: the same address is kept once, and the kept customer's default stays theirs.
  IF EXISTS (SELECT 1 FROM public.customer_addresses WHERE customer_id = k.id AND is_default) THEN
    UPDATE public.customer_addresses SET is_default = false WHERE customer_id = r.id AND is_default;
  END IF;
  FOR v_address IN
    SELECT g.id AS gone, (
      SELECT a.id FROM public.customer_addresses a
       WHERE a.customer_id = k.id
         AND a.region IS NOT DISTINCT FROM g.region AND a.block IS NOT DISTINCT FROM g.block
         AND a.road IS NOT DISTINCT FROM g.road AND a.house IS NOT DISTINCT FROM g.house
         AND a.flat IS NOT DISTINCT FROM g.flat
       ORDER BY a.created_at LIMIT 1) AS kept
      FROM public.customer_addresses g WHERE g.customer_id = r.id
  LOOP
    IF v_address.kept IS NOT NULL THEN
      UPDATE public.orders SET shipping_address_id = v_address.kept WHERE shipping_address_id = v_address.gone;
      DELETE FROM public.customer_addresses WHERE id = v_address.gone;
    ELSE
      UPDATE public.customer_addresses SET customer_id = k.id WHERE id = v_address.gone;
    END IF;
  END LOOP;

  UPDATE public.orders SET customer_id = k.id WHERE customer_id = r.id;
  GET DIAGNOSTICS v_orders = ROW_COUNT;
  UPDATE public.bookings SET customer_id = k.id WHERE customer_id = r.id;
  UPDATE public.abandoned_carts SET customer_id = k.id WHERE customer_id = r.id;
  UPDATE public.return_requests SET customer_id = k.id WHERE customer_id = r.id;
  UPDATE public.store_credits SET customer_id = k.id WHERE customer_id = r.id;
  UPDATE public.customer_push_devices SET customer_id = k.id WHERE customer_id = r.id;
  UPDATE public.customer_push_events SET customer_id = k.id WHERE customer_id = r.id;

  -- Measurements: the newer ones, with the history of both.
  SELECT * INTO v_keep_fit FROM public.customer_fit_passports WHERE customer_id = k.id;
  SELECT * INTO v_gone_fit FROM public.customer_fit_passports WHERE customer_id = r.id;
  IF v_gone_fit.id IS NOT NULL THEN
    IF v_keep_fit.id IS NULL THEN
      UPDATE public.customer_fit_passports SET customer_id = k.id WHERE id = v_gone_fit.id;
      UPDATE public.customer_fit_passport_history SET customer_id = k.id WHERE customer_id = r.id;
    ELSE
      UPDATE public.customer_fit_passport_history
         SET customer_id = k.id, passport_id = v_keep_fit.id WHERE customer_id = r.id;
      IF v_gone_fit.updated_at > v_keep_fit.updated_at THEN
        UPDATE public.customer_fit_passports
           SET measurements = v_gone_fit.measurements,
               fit_preference = v_gone_fit.fit_preference,
               preferred_length_unit = v_gone_fit.preferred_length_unit,
               tailoring_notes = v_gone_fit.tailoring_notes,
               consent_to_store = v_gone_fit.consent_to_store,
               verified_at = v_gone_fit.verified_at
         WHERE id = v_keep_fit.id;
      END IF;
      DELETE FROM public.customer_fit_passports WHERE id = v_gone_fit.id;
    END IF;
  END IF;

  -- Points: one account with what both hold, and the ledger of both.
  SELECT * INTO v_gone_account FROM public.loyalty_accounts
   WHERE brand_id = k.brand_id AND customer_id = r.id FOR UPDATE;
  SELECT id INTO v_keep_account FROM public.loyalty_accounts
   WHERE brand_id = k.brand_id AND customer_id = k.id FOR UPDATE;
  IF v_gone_account.id IS NOT NULL THEN
    IF v_keep_account IS NULL THEN
      UPDATE public.loyalty_accounts SET customer_id = k.id WHERE id = v_gone_account.id;
      UPDATE public.loyalty_ledger SET customer_id = k.id WHERE customer_id = r.id;
    ELSE
      UPDATE public.loyalty_accounts
         SET active_points = active_points + v_gone_account.active_points,
             pending_points = pending_points + v_gone_account.pending_points,
             lifetime_points = lifetime_points + v_gone_account.lifetime_points,
             lifetime_spent_points = lifetime_spent_points + v_gone_account.lifetime_spent_points,
             updated_at = now()
       WHERE id = v_keep_account;
      UPDATE public.loyalty_ledger
         SET customer_id = k.id, account_id = v_keep_account WHERE customer_id = r.id;
      DELETE FROM public.loyalty_accounts WHERE id = v_gone_account.id;
    END IF;
    PERFORM public.rpc_evaluate_customer_loyalty_tier(k.brand_id, k.id);
  END IF;

  -- Referrals: a person does not refer themselves, and is referred once.
  UPDATE public.loyalty_referral_codes c SET customer_id = k.id
   WHERE c.customer_id = r.id
     AND NOT EXISTS (SELECT 1 FROM public.loyalty_referral_codes x WHERE x.customer_id = k.id);
  DELETE FROM public.loyalty_referrals
   WHERE (referrer_customer_id, referred_customer_id) IN ((k.id, r.id), (r.id, k.id));
  UPDATE public.loyalty_referrals SET referrer_customer_id = k.id WHERE referrer_customer_id = r.id;
  UPDATE public.loyalty_referrals SET referred_customer_id = k.id
   WHERE referred_customer_id = r.id
     AND NOT EXISTS (SELECT 1 FROM public.loyalty_referrals x WHERE x.referred_customer_id = k.id);

  DELETE FROM public.customers WHERE id = r.id;
  UPDATE public.customers
     SET phone = COALESCE(NULLIF(btrim(k.phone), ''), r.phone),
         email = COALESCE(NULLIF(btrim(k.email), ''), r.email),
         auth_user_id = COALESCE(k.auth_user_id, r.auth_user_id),
         region = COALESCE(k.region, r.region),
         -- An address is one thing: its parts are taken from the customer whose area it is.
         block = CASE WHEN k.region IS NULL THEN r.block ELSE k.block END,
         road = CASE WHEN k.region IS NULL THEN r.road ELSE k.road END,
         house = CASE WHEN k.region IS NULL THEN r.house ELSE k.house END,
         flat = CASE WHEN k.region IS NULL THEN r.flat ELSE k.flat END,
         notes = NULLIF(concat_ws(E'\n', NULLIF(btrim(k.notes), ''), NULLIF(btrim(r.notes), '')), ''),
         -- One who asked to stop is not written to because the other record had agreed.
         opted_out_at = COALESCE(k.opted_out_at, r.opted_out_at),
         marketing_consent = (k.marketing_consent OR r.marketing_consent)
           AND k.opted_out_at IS NULL AND r.opted_out_at IS NULL,
         created_at = LEAST(k.created_at, r.created_at)
   WHERE id = k.id;

  INSERT INTO public.activity_logs (user_id, brand_id, action, message_en, message_ar, metadata)
  VALUES (auth.uid(), k.brand_id, 'customers_merged',
          'Two records of ' || k.name || ' were made one',
          'تم دمج سجلين للعميل ' || k.name,
          jsonb_build_object('kept', k.id, 'removed', r.id, 'removed_name', r.name,
                             'removed_phone', r.phone, 'orders_moved', v_orders));

  PERFORM set_config('boutq.merging_customers', '', true);
  RETURN jsonb_build_object('customer_id', k.id, 'orders_moved', v_orders);
END;
$function$;
REVOKE ALL ON FUNCTION public.merge_customers(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.merge_customers(uuid, uuid) TO authenticated;


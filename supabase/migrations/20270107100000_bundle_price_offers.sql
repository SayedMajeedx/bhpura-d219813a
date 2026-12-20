-- An offer of "any N pieces for a set price" (the owner's request of 2026-12-20: Pura wanted any
-- two of its abayas at its partner shop for 41 BHD until the year's end, online as in the shop).
-- None of the three kinds could say it: what a pair saves depends on which two the shopper picks.
--
--   bundle_price   any `bundle_quantity` pieces of the lines it reaches for `bundle_price`, as many
--                  sets as the cart holds (or up to max_sets). The dearest pieces make the sets, so
--                  the shopper gets the most a set can give; a set whose pieces cost no more than
--                  the set price is not taken, and pieces left over pay their own price.
--
-- It is an offer that stands alone, like a fixed amount off or buy X get Y: store_offers_outcome
-- weighs it against the pieces' best percentages together and keeps whichever saves more, so a
-- store's 30% and its "two for 41" are never added together and the shopper pays the lower. That
-- rule is unchanged; only what the new kind saves is added (store_offer_saving, redefined from the
-- live definition with the branch marked ADDED) and storefront_active_offers says its two values.

ALTER TABLE public.store_offers
  ADD COLUMN IF NOT EXISTS bundle_quantity integer
    CHECK (bundle_quantity IS NULL OR bundle_quantity BETWEEN 2 AND 100),
  ADD COLUMN IF NOT EXISTS bundle_price numeric(14,3)
    CHECK (bundle_price IS NULL OR bundle_price > 0);

COMMENT ON COLUMN public.store_offers.bundle_quantity IS
  'A bundle_price offer: how many pieces make a set.';
COMMENT ON COLUMN public.store_offers.bundle_price IS
  'A bundle_price offer: what a set of bundle_quantity pieces costs, in the store''s currency.';

ALTER TABLE public.store_offers DROP CONSTRAINT IF EXISTS store_offers_kind_check;
ALTER TABLE public.store_offers ADD CONSTRAINT store_offers_kind_check
  CHECK (kind IN ('discount', 'free_delivery', 'buy_x_get_y', 'bundle_price'));

ALTER TABLE public.store_offers DROP CONSTRAINT IF EXISTS store_offers_shape;
ALTER TABLE public.store_offers ADD CONSTRAINT store_offers_shape CHECK (
  (kind = 'discount' AND discount_type IS NOT NULL AND discount_value IS NOT NULL
    AND (discount_type = 'fixed' OR discount_value <= 100))
  OR kind = 'free_delivery'
  OR (kind = 'buy_x_get_y' AND buy_quantity IS NOT NULL AND get_quantity IS NOT NULL
    AND get_percent IS NOT NULL)
  -- ADDED (20270107100000)
  OR (kind = 'bundle_price' AND bundle_quantity IS NOT NULL AND bundle_price IS NOT NULL)
);

-- ── What an offer saves ─────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.store_offer_saving(p_offer jsonb, p_lines jsonb)
 RETURNS numeric
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$

DECLARE

  v_kind text := p_offer ->> 'kind';

  v_total numeric := 0;

  v_units integer := 0;

  v_saving numeric;

  v_x integer;

  v_y integer;

  v_prices numeric[];

  v_in_buy boolean[];

  v_buy integer;

  v_relevant integer;

  v_k integer;

  v_n integer;

  v_taken integer;

  v_sum numeric;

  i integer;
  -- ADDED (20270107100000): bundle_price.
  v_set_price numeric;
  v_set numeric;
  v_s integer;

BEGIN

  SELECT COALESCE(sum((l ->> 'line_total')::numeric), 0), COALESCE(sum((l ->> 'quantity')::integer), 0)

    INTO v_total, v_units

    FROM jsonb_array_elements(COALESCE(p_lines, '[]'::jsonb)) AS l

   WHERE (l ->> 'quantity')::integer > 0

     AND public.store_offer_reaches(p_offer, l);



  IF v_units = 0 THEN RETURN NULL; END IF;

  IF (p_offer ->> 'min_subtotal') IS NOT NULL AND v_total < (p_offer ->> 'min_subtotal')::numeric THEN

    RETURN NULL;

  END IF;

  IF (p_offer ->> 'min_items') IS NOT NULL AND v_units < (p_offer ->> 'min_items')::integer THEN

    RETURN NULL;

  END IF;



  IF v_kind = 'free_delivery' THEN RETURN 0; END IF;



  IF v_kind = 'discount' THEN

    IF p_offer ->> 'discount_type' = 'percentage' THEN

      v_saving := round(v_total * (p_offer ->> 'discount_value')::numeric / 100, 3);

      IF (p_offer ->> 'max_discount') IS NOT NULL THEN

        v_saving := least(v_saving, (p_offer ->> 'max_discount')::numeric);

      END IF;

    ELSE

      v_saving := (p_offer ->> 'discount_value')::numeric;

    END IF;

    RETURN least(greatest(v_saving, 0), v_total);

  END IF;



  -- ADDED (20270107100000): any N of its pieces for a set price. The pieces it reaches (up to 500
  -- of a line), dearest first, make as many sets of N as there are (up to max_sets); a set saves
  -- what its pieces cost over the set price, and a set that would cost no more than its pieces is
  -- not taken (nor any after it, which are cheaper). Pieces left over pay their own price.
  IF v_kind = 'bundle_price' THEN
    v_x := (p_offer ->> 'bundle_quantity')::integer;
    v_set_price := (p_offer ->> 'bundle_price')::numeric;
    IF v_x IS NULL OR v_x < 2 OR v_set_price IS NULL OR v_set_price <= 0 THEN RETURN NULL; END IF;

    SELECT array_agg((l.line ->> 'line_total')::numeric / (l.line ->> 'quantity')::integer
                     ORDER BY (l.line ->> 'line_total')::numeric / (l.line ->> 'quantity')::integer DESC, l.ord, n)
      INTO v_prices
      FROM jsonb_array_elements(COALESCE(p_lines, '[]'::jsonb)) WITH ORDINALITY AS l(line, ord)
     CROSS JOIN LATERAL generate_series(1, least((l.line ->> 'quantity')::integer, 500)) AS n
     WHERE (l.line ->> 'quantity')::integer > 0
       AND public.store_offer_reaches(p_offer, l.line);

    v_k := COALESCE(cardinality(v_prices), 0) / v_x;
    IF (p_offer ->> 'max_sets') IS NOT NULL THEN
      v_k := least(v_k, (p_offer ->> 'max_sets')::integer);
    END IF;

    v_sum := 0;
    FOR v_s IN 1 .. v_k LOOP
      v_set := 0;
      FOR i IN (v_s - 1) * v_x + 1 .. v_s * v_x LOOP
        v_set := v_set + v_prices[i];
      END LOOP;
      EXIT WHEN v_set <= v_set_price;
      v_sum := v_sum + (v_set - v_set_price);
    END LOOP;
    RETURN round(v_sum, 3);
  END IF;

  IF v_kind <> 'buy_x_get_y' THEN RETURN NULL; END IF;



  -- Every piece of the cart (up to 500 of a line), priced at its line's price per piece. The

  -- pieces given are the cheapest of the "get" lines (a piece that does not also count as bought

  -- first, at the same price); the sets are as many as leave enough pieces bought.

  v_x := (p_offer ->> 'buy_quantity')::integer;

  v_y := (p_offer ->> 'get_quantity')::integer;



  WITH pieces AS (

    SELECT l.ord, n,

           (l.line ->> 'line_total')::numeric / (l.line ->> 'quantity')::integer AS price,

           public.store_offer_reaches(p_offer, l.line) AS in_buy,

           public.store_offer_reaches(p_offer, l.line, true) AS in_get

      FROM jsonb_array_elements(COALESCE(p_lines, '[]'::jsonb)) WITH ORDINALITY AS l(line, ord)

     CROSS JOIN LATERAL generate_series(1, least((l.line ->> 'quantity')::integer, 500)) AS n

     WHERE (l.line ->> 'quantity')::integer > 0

  )

  SELECT array_agg(price ORDER BY price, in_buy, ord, n) FILTER (WHERE in_get),

         array_agg(in_buy ORDER BY price, in_buy, ord, n) FILTER (WHERE in_get),

         count(*) FILTER (WHERE in_buy),

         count(*) FILTER (WHERE in_buy OR in_get)

    INTO v_prices, v_in_buy, v_buy, v_relevant

    FROM pieces;



  IF v_prices IS NULL THEN RETURN 0; END IF;



  v_k := v_relevant / (v_x + v_y);

  IF (p_offer ->> 'max_sets') IS NOT NULL THEN

    v_k := least(v_k, (p_offer ->> 'max_sets')::integer);

  END IF;



  WHILE v_k > 0 LOOP

    v_n := v_k * v_y;

    IF v_n <= cardinality(v_prices) THEN

      v_taken := 0;

      v_sum := 0;

      FOR i IN 1 .. v_n LOOP

        v_sum := v_sum + v_prices[i];

        IF v_in_buy[i] THEN v_taken := v_taken + 1; END IF;

      END LOOP;

      IF v_buy - v_taken >= v_k * v_x THEN

        RETURN round(v_sum * (p_offer ->> 'get_percent')::numeric / 100, 3);

      END IF;

    END IF;

    v_k := v_k - 1;

  END LOOP;



  RETURN 0;

END;

$function$;

-- ── What a shopper reads ────────────────────────────────────────────────────────────────────────
-- Redefined from 20261209100000 with the two values added.
CREATE OR REPLACE FUNCTION public.storefront_active_offers(p_brand_slug text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'id', o.id, 'kind', o.kind, 'name_ar', o.name_ar, 'name_en', o.name_en,
           'ends_at', o.ends_at, 'min_subtotal', o.min_subtotal, 'min_items', o.min_items,
           'product_ids', o.product_ids, 'category_slugs', o.category_slugs,
           'exclude_sale_items', o.exclude_sale_items,
           'discount_type', o.discount_type, 'discount_value', o.discount_value,
           'max_discount', o.max_discount,
           'buy_quantity', o.buy_quantity, 'get_quantity', o.get_quantity,
           'get_product_ids', o.get_product_ids, 'get_category_slugs', o.get_category_slugs,
           'get_percent', o.get_percent, 'max_sets', o.max_sets, 'local_only', o.local_only,
           'regions', o.regions,
           'pieces', o.pieces,
           'terms_ar', o.terms_ar, 'terms_en', o.terms_en,
           -- ADDED (20270107100000): a bundle's set.
           'bundle_quantity', o.bundle_quantity, 'bundle_price', o.bundle_price
         ) ORDER BY o.created_at, o.id), '[]'::jsonb)
    FROM public.store_offers o
    JOIN public.brands b ON b.id = o.brand_id AND b.is_active
   WHERE b.slug = p_brand_slug
     AND o.is_active
     AND (o.starts_at IS NULL OR o.starts_at <= now())
     AND (o.ends_at IS NULL OR o.ends_at > now())
$function$;

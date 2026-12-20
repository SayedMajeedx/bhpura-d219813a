-- A store's bundle offer and its percentage offers in one order (the owner's request of 2026-12-20).
-- With "any two for 41" and "30% off" both on, three abayas were either one pair at 41 and the third
-- at its full price, or 30% on all three: a shopper paid less by placing two orders (a pair, then one
-- piece). Now one order is split the best way: the bundle's sets take the dearest pieces it reaches,
-- and every piece left (and every piece the bundle does not reach) takes its best percentage offer,
-- each capped by its own max_discount, at the number of sets that saves most. A set is never made of
-- pieces that save more at their percentage, and no piece takes both.
--
--   store_offers_bundle_mix(bundle, percentage offers, lines) -> { saving, applied }   (new)
--   store_offers_outcome   redefined from its live definition (20261208100000), lines marked ADDED:
--                          the mix is one more candidate, kept only when it saves strictly more than
--                          the percentages alone and the best stand-alone offer. Everything else
--                          (fixed amounts and buy X get Y stand alone, the code rule, free delivery)
--                          is unchanged.

CREATE OR REPLACE FUNCTION public.store_offers_bundle_mix(p_bundle jsonb, p_percent jsonb, p_lines jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
DECLARE
  v_q integer := (p_bundle ->> 'bundle_quantity')::integer;
  v_set_price numeric := (p_bundle ->> 'bundle_price')::numeric;
  v_max integer := (p_bundle ->> 'max_sets')::integer;
  v_np integer := COALESCE(jsonb_array_length(p_percent), 0);
  v_prices numeric[];     -- every piece: the bundle's own first (dearest first), then the rest
  v_pct integer[];        -- each piece's best percentage offer (its place in p_percent), 0 for none
  v_in integer;           -- how many pieces the bundle reaches
  v_sets integer;
  v_k integer;
  v_i integer;
  v_j integer;
  v_set numeric;
  v_sets_saving numeric := 0;
  v_sum numeric[];
  v_off jsonb;
  v_amt numeric;
  v_total numeric;
  v_pct_total numeric;
  v_best numeric := 0;
  v_best_applied jsonb := '[]'::jsonb;
  v_applied jsonb;
BEGIN
  IF v_q IS NULL OR v_q < 2 OR v_set_price IS NULL OR v_set_price <= 0 OR v_np = 0 THEN
    RETURN jsonb_build_object('saving', 0, 'applied', '[]'::jsonb);
  END IF;

  WITH lines AS (
    SELECT ord, line
      FROM jsonb_array_elements(COALESCE(p_lines, '[]'::jsonb)) WITH ORDINALITY AS t(line, ord)
     WHERE (line ->> 'quantity')::integer > 0
  ), pieces AS (
    SELECT l.ord, n,
           (l.line ->> 'line_total')::numeric / (l.line ->> 'quantity')::integer AS price,
           public.store_offer_reaches(p_bundle, l.line) AS in_bundle,
           COALESCE((
             SELECT f.ord::integer
               FROM jsonb_array_elements(p_percent) WITH ORDINALITY AS f(offer, ord)
              WHERE public.store_offer_reaches(f.offer, l.line)
              ORDER BY (f.offer ->> 'discount_value')::numeric DESC, f.ord
              LIMIT 1), 0) AS pct
      FROM lines l
      CROSS JOIN LATERAL generate_series(1, least((l.line ->> 'quantity')::integer, 500)) AS n
  )
  SELECT array_agg(price ORDER BY in_bundle DESC, price DESC, ord, n),
         array_agg(pct ORDER BY in_bundle DESC, price DESC, ord, n),
         count(*) FILTER (WHERE in_bundle)
    INTO v_prices, v_pct, v_in
    FROM pieces;

  v_sets := COALESCE(v_in, 0) / v_q;
  IF v_max IS NOT NULL THEN v_sets := least(v_sets, v_max); END IF;

  FOR v_k IN 1..v_sets LOOP
    -- the k-th set, of the next dearest pieces; one that saves nothing ends the sets
    v_set := 0;
    FOR v_i IN (v_k - 1) * v_q + 1 .. v_k * v_q LOOP
      v_set := v_set + v_prices[v_i];
    END LOOP;
    EXIT WHEN v_set <= v_set_price;
    v_sets_saving := v_sets_saving + (v_set - v_set_price);

    -- every piece outside the k sets at its best percentage, each offer capped by its own most
    v_sum := array_fill(0::numeric, ARRAY[v_np]);
    FOR v_i IN v_k * v_q + 1 .. COALESCE(array_length(v_prices, 1), 0) LOOP
      IF v_pct[v_i] > 0 THEN
        v_sum[v_pct[v_i]] := v_sum[v_pct[v_i]] + v_prices[v_i];
      END IF;
    END LOOP;
    v_pct_total := 0;
    v_applied := jsonb_build_array(jsonb_build_object(
      'id', p_bundle -> 'id', 'kind', p_bundle ->> 'kind',
      'name_ar', p_bundle ->> 'name_ar', 'name_en', p_bundle ->> 'name_en',
      'amount', round(v_sets_saving, 3)));
    FOR v_j IN 1..v_np LOOP
      CONTINUE WHEN v_sum[v_j] <= 0;
      v_off := p_percent -> (v_j - 1);
      v_amt := least(round(v_sum[v_j] * (v_off ->> 'discount_value')::numeric / 100, 3),
                     COALESCE((v_off ->> 'max_discount')::numeric, v_sum[v_j]),
                     v_sum[v_j]);
      CONTINUE WHEN v_amt <= 0;
      v_pct_total := v_pct_total + v_amt;
      v_applied := v_applied || jsonb_build_array(jsonb_build_object(
        'id', v_off -> 'id', 'kind', v_off ->> 'kind',
        'name_ar', v_off ->> 'name_ar', 'name_en', v_off ->> 'name_en', 'amount', v_amt));
    END LOOP;

    v_total := round(v_sets_saving, 3) + v_pct_total;
    IF v_total > v_best THEN
      v_best := v_total;
      v_best_applied := v_applied;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('saving', v_best, 'applied', v_best_applied);
END;
$function$;

-- A pure reckoning like store_offers_outcome, which calls it with its caller's rights: same grants.

CREATE OR REPLACE FUNCTION public.store_offers_outcome(p_offers jsonb, p_lines jsonb, p_mode text, p_code_discount numeric, p_fulfillment text, p_country text)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
DECLARE
  o jsonb;
  v_saving numeric;
  v_best jsonb;
  v_best_saving numeric := 0;
  v_free jsonb;
  v_subtotal numeric;
  v_code numeric := greatest(COALESCE(p_code_discount, 0), 0);
  v_keep boolean;
  v_offer numeric;
  v_applied jsonb := '[]'::jsonb;
  -- ADDED (20261208100000): the percentage offers that qualify, and what they take together.
  v_percent jsonb := '[]'::jsonb;
  v_pieces numeric := 0;
  v_pieces_applied jsonb := '[]'::jsonb;
  v_chosen jsonb;
  v_left numeric;
  a jsonb;
  v_amount numeric;
  -- ADDED (20270108100000): the bundle offers that qualify, and the best of each with percentages.
  v_bundles jsonb := '[]'::jsonb;
  v_mix jsonb;
  v_mix_saving numeric := 0;
  v_mix_applied jsonb;
BEGIN
  SELECT COALESCE(sum((l ->> 'line_total')::numeric), 0)
    INTO v_subtotal
    FROM jsonb_array_elements(COALESCE(p_lines, '[]'::jsonb)) AS l
   WHERE (l ->> 'quantity')::integer > 0;

  FOR o IN SELECT value FROM jsonb_array_elements(COALESCE(p_offers, '[]'::jsonb)) LOOP
    v_saving := public.store_offer_saving(o, p_lines);
    CONTINUE WHEN v_saving IS NULL;
    IF o ->> 'kind' = 'free_delivery' THEN
      IF v_free IS NULL
         AND p_fulfillment = 'delivery'
         AND (NOT COALESCE((o ->> 'local_only')::boolean, true) OR COALESCE(p_country, 'BH') = 'BH') THEN
        v_free := o;
      END IF;
    ELSE
      IF o ->> 'kind' = 'discount' AND o ->> 'discount_type' = 'percentage' THEN
        v_percent := v_percent || jsonb_build_array(o);
      END IF;
      -- ADDED (20270108100000)
      IF o ->> 'kind' = 'bundle_price' THEN
        v_bundles := v_bundles || jsonb_build_array(o);
      END IF;
      IF v_saving > v_best_saving THEN
        v_best := o;
        v_best_saving := v_saving;
      END IF;
    END IF;
  END LOOP;

  -- ADDED (20261208100000): each piece its best percentage offer (the highest; the older offer on
  -- a tie), each offer on the pieces it took, capped by its own max_discount.
  IF jsonb_array_length(v_percent) > 1 THEN
    WITH lines AS (
      SELECT ord, line
        FROM jsonb_array_elements(COALESCE(p_lines, '[]'::jsonb)) WITH ORDINALITY AS t(line, ord)
       WHERE (line ->> 'quantity')::integer > 0
    ), offers AS (
      SELECT ord AS oord, offer FROM jsonb_array_elements(v_percent) WITH ORDINALITY AS t(offer, ord)
    ), picked AS (
      SELECT DISTINCT ON (l.ord) l.ord, l.line, f.oord, f.offer
        FROM lines l
        JOIN offers f ON public.store_offer_reaches(f.offer, l.line)
       ORDER BY l.ord, (f.offer ->> 'discount_value')::numeric DESC, f.oord
    ), per_offer AS (
      SELECT oord, offer, sum((line ->> 'line_total')::numeric) AS total
        FROM picked GROUP BY oord, offer
    ), amounts AS (
      SELECT oord, offer,
             least(round(total * (offer ->> 'discount_value')::numeric / 100, 3),
                   COALESCE((offer ->> 'max_discount')::numeric, total),
                   total) AS amount
        FROM per_offer
    )
    SELECT COALESCE(sum(amount), 0),
           COALESCE(jsonb_agg(jsonb_build_object(
             'id', offer -> 'id', 'kind', offer ->> 'kind',
             'name_ar', offer ->> 'name_ar', 'name_en', offer ->> 'name_en', 'amount', amount)
             ORDER BY oord) FILTER (WHERE amount > 0), '[]'::jsonb)
      INTO v_pieces, v_pieces_applied
      FROM amounts;
  END IF;

  -- ADDED (20270108100000): a bundle's sets on the dearest pieces and each piece left its best
  -- percentage, at the number of sets that saves most (the owner's decision of 2026-12-20: three
  -- abayas are two for 41 and the third at 30%, as two orders would have been).
  IF jsonb_array_length(v_percent) > 0 THEN
    FOR o IN SELECT value FROM jsonb_array_elements(v_bundles) LOOP
      v_mix := public.store_offers_bundle_mix(o, v_percent, p_lines);
      IF (v_mix ->> 'saving')::numeric > v_mix_saving THEN
        v_mix_saving := (v_mix ->> 'saving')::numeric;
        v_mix_applied := v_mix -> 'applied';
      END IF;
    END LOOP;
  END IF;

  IF v_mix_saving > greatest(v_pieces, v_best_saving) THEN
    v_best_saving := v_mix_saving;
    v_chosen := v_mix_applied;
  ELSIF v_pieces > v_best_saving THEN
    v_best_saving := v_pieces;
    v_chosen := v_pieces_applied;
  ELSIF v_best IS NOT NULL THEN
    v_chosen := jsonb_build_array(jsonb_build_object(
      'id', v_best -> 'id', 'kind', v_best ->> 'kind',
      'name_ar', v_best ->> 'name_ar', 'name_en', v_best ->> 'name_en', 'amount', v_best_saving));
  ELSE
    v_chosen := '[]'::jsonb;
  END IF;

  v_code := least(v_code, v_subtotal);
  IF p_mode = 'together' THEN
    v_keep := v_code > 0;
    v_offer := least(v_best_saving, greatest(v_subtotal - v_code, 0));
  ELSIF p_mode = 'code_first' THEN
    v_keep := v_code > 0;
    v_offer := CASE WHEN v_keep THEN 0 ELSE v_best_saving END;
  ELSE
    v_keep := v_code > 0 AND v_code >= v_best_saving;
    v_offer := CASE WHEN v_keep THEN 0 ELSE v_best_saving END;
  END IF;

  -- ADDED (20261208100000): the offers applied, each its own part; what a code leaves room for
  -- comes off the last ones first.
  v_left := v_offer;
  FOR a IN SELECT value FROM jsonb_array_elements(v_chosen) LOOP
    v_amount := least((a ->> 'amount')::numeric, v_left);
    EXIT WHEN v_amount <= 0;
    v_applied := v_applied || jsonb_build_array(a || jsonb_build_object('amount', v_amount));
    v_left := v_left - v_amount;
  END LOOP;
  IF v_free IS NOT NULL THEN
    v_applied := v_applied || jsonb_build_array(jsonb_build_object(
      'id', v_free -> 'id', 'kind', 'free_delivery',
      'name_ar', v_free ->> 'name_ar', 'name_en', v_free ->> 'name_en', 'amount', 0));
  END IF;

  RETURN jsonb_build_object(
    'offer_discount', v_offer,
    'code_discount', CASE WHEN v_keep THEN v_code ELSE 0 END,
    'code_kept', v_keep,
    'code_dropped', v_code > 0 AND NOT v_keep,
    'free_delivery', v_free IS NOT NULL,
    'applied', v_applied
  );
END;
$function$;

-- Consent-scoped checkout attribution. An order link is written once by the server, only
-- with the order's checkout capability; the browser cannot link arbitrary orders.
CREATE TABLE IF NOT EXISTS public.storefront_order_attributions (
  order_id uuid PRIMARY KEY REFERENCES public.orders(id) ON DELETE CASCADE,
  brand_id uuid NOT NULL,
  session_id uuid NOT NULL,
  FOREIGN KEY (brand_id, session_id) REFERENCES public.storefront_sessions(brand_id, session_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS storefront_order_attributions_session
  ON public.storefront_order_attributions(brand_id, session_id);
ALTER TABLE public.storefront_order_attributions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.storefront_order_attributions FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.storefront_order_attributions TO service_role;

CREATE OR REPLACE FUNCTION public.link_storefront_order_visit(
  p_order_id uuid, p_brand_id uuid, p_session uuid, p_confirmation_token text
)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO 'public'
AS $function$
  INSERT INTO public.storefront_order_attributions(order_id, brand_id, session_id)
  SELECT o.id, o.brand_id, s.session_id
  FROM public.orders o
  JOIN public.storefront_sessions s ON s.brand_id = o.brand_id AND s.session_id = p_session
  WHERE o.id = p_order_id AND o.brand_id = p_brand_id
    AND o.channel = 'storefront'
    AND o.confirmation_email_token::text = p_confirmation_token
    AND length(p_confirmation_token) BETWEEN 8 AND 200
    AND o.created_at >= now() - interval '1 hour'
    AND s.first_seen <= o.created_at + interval '1 minute'
    AND s.reached >= 4
  ON CONFLICT (order_id) DO NOTHING;
$function$;
REVOKE ALL ON FUNCTION public.link_storefront_order_visit(uuid, uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.link_storefront_order_visit(uuid, uuid, uuid, text) TO service_role;

-- Count visits by their start date, not orders by their order date. Orders may arrive later.
-- Older sessions were never linked to orders; their browser events are not backfilled as orders.
CREATE OR REPLACE FUNCTION public.storefront_campaign_attribution(
  p_brand_id uuid, p_from timestamptz, p_to timestamptz
)
RETURNS TABLE (source text, campaign text, visits bigint, product_views bigint, carts bigint,
  checkouts bigint, purchase_sessions bigint, linked_orders bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF p_brand_id IS NULL OR NOT public.can_access_brand(p_brand_id) THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  WITH cohort AS (
    SELECT s.session_id, s.source, s.campaign, s.reached
    FROM public.storefront_sessions s
    WHERE s.brand_id = p_brand_id AND s.first_seen >= p_from AND s.first_seen < p_to
  ), linked AS (
    SELECT a.session_id, count(*) AS orders
    FROM cohort c
    JOIN public.storefront_order_attributions a ON a.brand_id = p_brand_id AND a.session_id = c.session_id
    JOIN public.orders o ON o.id = a.order_id AND o.brand_id = a.brand_id
    WHERE lower(coalesce(o.status, '')) NOT IN ('draft', 'failed', 'voided')
    GROUP BY a.session_id
  )
  SELECT c.source, c.campaign, count(*), count(*) FILTER (WHERE c.reached >= 2),
    count(*) FILTER (WHERE c.reached >= 3), count(*) FILTER (WHERE c.reached >= 4),
    count(*) FILTER (WHERE c.reached >= 5), coalesce(sum(l.orders), 0)::bigint
  FROM cohort c LEFT JOIN linked l ON l.session_id = c.session_id
  GROUP BY c.source, c.campaign
  ORDER BY count(*) DESC, c.source, c.campaign
  LIMIT 30;
END;
$function$;
REVOKE ALL ON FUNCTION public.storefront_campaign_attribution(uuid, timestamptz, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.storefront_campaign_attribution(uuid, timestamptz, timestamptz) TO authenticated, service_role;

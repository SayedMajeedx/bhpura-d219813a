-- Phase 4A: report recorded cancellation refunds using the actual settlement amount/date.
-- Never count them again as legacy full-order refunds or subtract them again from sales.
-- For legacy refunds on still-sold orders, remove net merchandise from net sales, not VAT/delivery.
-- Existing staff-only RPC signatures and grants are preserved; no data is rewritten.
CREATE OR REPLACE FUNCTION public.rpc_reporting_processed_returns(p_start_date timestamp with time zone, p_end_date timestamp with time zone, p_tz text DEFAULT 'UTC'::text, p_brand_slug text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_brand_id uuid := public.reporting_brand_id(p_brand_slug);
BEGIN
  RETURN COALESCE((
    WITH processed AS (
      SELECT o.currency,
        SUM(rr.net_refund_amount)::numeric AS processed_refunds,
        SUM(GREATEST(rr.total_item_refund - rr.pro_rated_discount_deduction, 0))::numeric AS refunded_merchandise,
        -- Deducted only from an order that is still revenue: a fully returned or refunded
        -- order no longer counts as sold, so its revenue is already gone.
        SUM(CASE WHEN public.order_counts_as_sold(o.status)
          THEN rr.net_refund_amount ELSE 0 END)::numeric AS revenue_deduction,
        SUM(CASE WHEN public.order_counts_as_sold(o.status)
          THEN GREATEST(rr.total_item_refund - rr.pro_rated_discount_deduction, 0) ELSE 0 END)::numeric AS merchandise_deduction
      FROM public.return_requests rr
      JOIN public.orders o ON o.id = rr.order_id AND o.brand_id = rr.brand_id
      WHERE rr.brand_id = v_brand_id
        AND rr.refund_status = 'processed'
        AND rr.refund_processed_at >= p_start_date
        AND rr.refund_processed_at < p_end_date
      GROUP BY o.currency
    ), cogs_reversals AS (
      SELECT o.currency,
        SUM(ri.restocked_quantity * COALESCE(oi.unit_cost, 0))::numeric AS returned_cogs_reversal
      FROM public.return_requests rr
      JOIN public.orders o ON o.id = rr.order_id AND o.brand_id = rr.brand_id
      JOIN public.return_items ri ON ri.return_id = rr.id AND ri.brand_id = rr.brand_id
      JOIN public.order_items oi ON oi.id = ri.order_item_id AND oi.brand_id = rr.brand_id AND oi.order_id = o.id
      WHERE rr.brand_id = v_brand_id
        AND rr.refund_status = 'processed'
        AND rr.refund_processed_at >= p_start_date
        AND rr.refund_processed_at < p_end_date
        AND ri.restocked = true
        AND public.order_counts_as_sold(o.status)
      GROUP BY o.currency
    ), cancellation_refunds AS (
      -- Only money actually recorded as given back, on its settlement date.
      -- Cancelled orders are excluded from sales; these amounts are cash-refund information only.
      SELECT COALESCE(r.currency, o.currency) AS currency, SUM(r.amount)::numeric AS refunded_amount
      FROM public.order_refunds r
      JOIN public.orders o ON o.id = r.order_id AND o.brand_id = r.brand_id
      WHERE r.brand_id = v_brand_id AND r.status = 'recorded'
        AND COALESCE(r.settled_at, r.created_at) >= p_start_date
        AND COALESCE(r.settled_at, r.created_at) < p_end_date
      GROUP BY COALESCE(r.currency, o.currency)
    ), legacy AS (
      -- An order whose payment was refunded with no return record.
      SELECT o.currency, SUM(o.total)::numeric AS legacy_refunds,
        SUM(o.total) FILTER (WHERE public.order_counts_as_sold(o.status))::numeric AS legacy_deduction,
        SUM(GREATEST(COALESCE(o.subtotal, 0) - COALESCE(o.discount, 0), 0))
          FILTER (WHERE public.order_counts_as_sold(o.status))::numeric AS legacy_merchandise_deduction
      FROM public.orders o
      WHERE o.brand_id = v_brand_id
        AND lower(COALESCE(o.payment_status, '')) = 'refunded'
        AND o.created_at >= p_start_date AND o.created_at < p_end_date
        AND NOT EXISTS (
          SELECT 1 FROM public.return_requests rr
          WHERE rr.order_id = o.id AND rr.brand_id = o.brand_id AND rr.refund_status = 'processed'
        )
        AND NOT EXISTS (
          SELECT 1 FROM public.order_refunds r
          WHERE r.order_id = o.id AND r.brand_id = o.brand_id AND r.status = 'recorded'
        )
      GROUP BY o.currency
    ), currencies AS (
      SELECT currency FROM processed UNION SELECT currency FROM cogs_reversals UNION SELECT currency FROM legacy
      UNION SELECT currency FROM cancellation_refunds
    )
    SELECT jsonb_agg(jsonb_build_object(
      'currency', c.currency,
      'refunded_total', COALESCE(p.processed_refunds, 0) + COALESCE(l.legacy_refunds, 0) + COALESCE(cr.refunded_amount, 0),
      'recorded_cancellation_refunds', COALESCE(cr.refunded_amount, 0),
      'refunded_merchandise', COALESCE(p.refunded_merchandise, 0) + COALESCE(l.legacy_merchandise_deduction, 0),
      'revenue_deduction', COALESCE(p.revenue_deduction, 0) + COALESCE(l.legacy_deduction, 0),
      'merchandise_deduction', COALESCE(p.merchandise_deduction, 0) + COALESCE(l.legacy_merchandise_deduction, 0),
      'returned_cogs_reversal', COALESCE(r.returned_cogs_reversal, 0)
    ))
    FROM currencies c
    LEFT JOIN processed p ON p.currency = c.currency
    LEFT JOIN cogs_reversals r ON r.currency = c.currency
    LEFT JOIN legacy l ON l.currency = c.currency
    LEFT JOIN cancellation_refunds cr ON cr.currency = c.currency
  ), '[]'::jsonb);
END;
$function$;

CREATE OR REPLACE FUNCTION public.rpc_reporting_margins(p_start_date timestamp with time zone, p_end_date timestamp with time zone, p_include_historical boolean DEFAULT false, p_brand_slug text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_brand_id uuid := public.reporting_brand_id(p_brand_slug);
BEGIN
  RETURN COALESCE((
    WITH sold AS (
      SELECT o.* FROM public.orders o
      WHERE o.brand_id = v_brand_id
        AND o.created_at >= p_start_date AND o.created_at < p_end_date
        AND public.reporting_counts_order(o.status, p_include_historical)
    ),
    lines AS (
      SELECT o.id AS order_id, o.currency, oi.product_id, CASE WHEN oi.gift_line IS NOT NULL THEN 'gift' WHEN EXISTS (
          SELECT 1 FROM public.order_alterations a WHERE a.charge_item_id = oi.id
        ) THEN 'alteration' END AS kind,
        oi.quantity, oi.unit_cost,
        COALESCE(o.subtotal, 0) AS order_subtotal, COALESCE(o.discount, 0) AS order_discount,
        lower(COALESCE(o.fulfillment_status, o.status, '')) IN
          ('fulfilled', 'delivered', 'completed', 'shipped', 'picked_up') AS has_left,
        COALESCE(oi.packaging_cost_snapshot, 0) AS packaging,
        GREATEST(COALESCE(oi.line_total, 0), 0) AS value,
        sum(GREATEST(COALESCE(oi.line_total, 0), 0)) OVER (PARTITION BY o.id) AS order_value,
        oi.quantity::numeric / NULLIF(sum(oi.quantity) OVER (PARTITION BY o.id), 0) AS quantity_share
      FROM sold o
      JOIN public.order_items oi ON oi.order_id = o.id AND oi.brand_id = v_brand_id
    ),
    store_lines AS (
      SELECT currency, product_id, kind,
        sum(quantity)::numeric AS units,
        sum(order_subtotal * CASE WHEN order_value > 0 THEN value / order_value
          ELSE COALESCE(quantity_share, 0) END) AS gross_sales,
        sum(order_discount * CASE WHEN order_value > 0 THEN value / order_value
          ELSE COALESCE(quantity_share, 0) END) AS discounts,
        sum(quantity * (COALESCE(unit_cost, 0) + CASE WHEN has_left THEN packaging ELSE 0 END)) AS cost,
        sum(quantity) FILTER (WHERE unit_cost IS NULL)::numeric AS missing_cost_units
      FROM lines GROUP BY currency, product_id, kind
    ),
    returned AS (
      -- A processed return's merchandise refund, shared over the pieces it returned.
      SELECT o.currency, COALESCE(ri.product_id, oi.product_id) AS product_id,
        CASE WHEN oi.gift_line IS NOT NULL THEN 'gift' WHEN EXISTS (
          SELECT 1 FROM public.order_alterations a WHERE a.charge_item_id = oi.id
        ) THEN 'alteration' END AS kind,
        GREATEST(rr.total_item_refund - rr.pro_rated_discount_deduction, 0) *
          CASE WHEN sum(GREATEST(COALESCE(ri.total_price, 0), 0)) OVER (PARTITION BY rr.id) > 0
            THEN GREATEST(COALESCE(ri.total_price, 0), 0)
              / sum(GREATEST(COALESCE(ri.total_price, 0), 0)) OVER (PARTITION BY rr.id)
            ELSE 1.0 / count(*) OVER (PARTITION BY rr.id) END AS deduction,
        CASE WHEN ri.restocked THEN COALESCE(ri.restocked_quantity, 0) * COALESCE(oi.unit_cost, 0)
          ELSE 0 END AS cost_back
      FROM public.return_requests rr
      JOIN public.orders o ON o.id = rr.order_id AND o.brand_id = rr.brand_id
      JOIN public.return_items ri ON ri.return_id = rr.id AND ri.brand_id = rr.brand_id
      LEFT JOIN public.order_items oi ON oi.id = ri.order_item_id AND oi.brand_id = rr.brand_id AND oi.order_id = o.id
      WHERE rr.brand_id = v_brand_id
        AND rr.refund_status = 'processed'
        AND rr.refund_processed_at >= p_start_date AND rr.refund_processed_at < p_end_date
        AND public.order_counts_as_sold(o.status)
    ),
    refunded_orders AS (
      -- A legacy refund: net merchandise, excluding delivery and VAT, across its lines.
      SELECT o.currency, oi.product_id, CASE WHEN oi.gift_line IS NOT NULL THEN 'gift' WHEN EXISTS (
          SELECT 1 FROM public.order_alterations a WHERE a.charge_item_id = oi.id
        ) THEN 'alteration' END AS kind,
        GREATEST(COALESCE(o.subtotal, 0) - COALESCE(o.discount, 0), 0) * CASE
          WHEN sum(GREATEST(COALESCE(oi.line_total, 0), 0)) OVER (PARTITION BY o.id) > 0
            THEN GREATEST(COALESCE(oi.line_total, 0), 0)
              / sum(GREATEST(COALESCE(oi.line_total, 0), 0)) OVER (PARTITION BY o.id)
          ELSE 1.0 / count(*) OVER (PARTITION BY o.id) END AS deduction
      FROM public.orders o
      JOIN public.order_items oi ON oi.order_id = o.id AND oi.brand_id = v_brand_id
      WHERE o.brand_id = v_brand_id
        AND lower(COALESCE(o.payment_status, '')) = 'refunded'
        AND o.created_at >= p_start_date AND o.created_at < p_end_date
        AND public.order_counts_as_sold(o.status)
        AND NOT EXISTS (
          SELECT 1 FROM public.return_requests r
          WHERE r.order_id = o.id AND r.brand_id = o.brand_id AND r.refund_status = 'processed'
        )
        AND NOT EXISTS (
          SELECT 1 FROM public.order_refunds r
          WHERE r.order_id = o.id AND r.brand_id = o.brand_id AND r.status = 'recorded'
        )
    ),
    returns_by_product AS (
      SELECT currency, product_id, kind, sum(deduction) AS returns, sum(cost_back) AS cost_back
      FROM (
        SELECT currency, product_id, kind, deduction, cost_back FROM returned
        UNION ALL
        SELECT currency, product_id, kind, deduction, 0 FROM refunded_orders
      ) r
      GROUP BY currency, product_id, kind
    ),
    partner AS (
      SELECT i.currency, v.product_id, NULL::text AS kind,
        sum(s.quantity)::numeric AS units,
        sum(s.gross_amount) AS gross_sales,
        sum(s.product_cost_snapshot + s.packaging_cost_snapshot) AS cost
      FROM public.incubator_sales s
      JOIN public.incubators i ON i.id = s.incubator_id
      JOIN public.product_variants v ON v.id = s.variant_id
      WHERE s.brand_id = v_brand_id AND s.status = 'confirmed'
        AND s.sold_at >= p_start_date AND s.sold_at < p_end_date
      GROUP BY i.currency, v.product_id
    ),
    keys AS (
      SELECT currency, product_id, kind FROM store_lines
      UNION SELECT currency, product_id, kind FROM returns_by_product
      UNION SELECT currency, product_id, kind FROM partner
    )
    SELECT jsonb_agg(jsonb_build_object(
      'currency', k.currency,
      'product_id', k.product_id,
      'line_kind', k.kind,
      'product_name', p.name,
      'product_name_ar', p.name_ar,
      'category', cat.slug,
      'category_name', COALESCE(cat.name_en, p.category),
      'category_name_ar', cat.name_ar,
      'units', COALESCE(sl.units, 0) + COALESCE(pa.units, 0),
      'partner_units', COALESCE(pa.units, 0),
      -- Full precision: a product's share is rounded only where it is shown, so the products
      -- add up to the statement to the fils however many there are.
      'gross_sales', COALESCE(sl.gross_sales, 0) + COALESCE(pa.gross_sales, 0),
      'partner_sales', COALESCE(pa.gross_sales, 0),
      'discounts', COALESCE(sl.discounts, 0),
      'returns', COALESCE(rp.returns, 0),
      -- Not held at zero per product: a restocked return of an earlier sale gives its cost back
      -- in the period it was processed, as the statement counts it.
      'cost_of_goods', COALESCE(sl.cost, 0) + COALESCE(pa.cost, 0) - COALESCE(rp.cost_back, 0),
      'missing_cost_units', COALESCE(sl.missing_cost_units, 0)
    ) ORDER BY k.currency, p.name NULLS LAST)
    FROM keys k
    LEFT JOIN public.products p ON p.id = k.product_id
    LEFT JOIN LATERAL (
      SELECT c.slug, c.name_en, c.name_ar FROM public.categories c
      WHERE c.brand_id = v_brand_id AND p.category IS NOT NULL
        AND (c.slug = p.category OR lower(c.name_en) = lower(p.category))
      ORDER BY (c.slug = p.category) DESC
      LIMIT 1
    ) cat ON true
    LEFT JOIN store_lines sl ON sl.currency = k.currency AND sl.product_id IS NOT DISTINCT FROM k.product_id
      AND sl.kind IS NOT DISTINCT FROM k.kind
    LEFT JOIN returns_by_product rp ON rp.currency = k.currency AND rp.product_id IS NOT DISTINCT FROM k.product_id
      AND rp.kind IS NOT DISTINCT FROM k.kind
    LEFT JOIN partner pa ON pa.currency = k.currency AND pa.product_id IS NOT DISTINCT FROM k.product_id
      AND pa.kind IS NOT DISTINCT FROM k.kind
  ), '[]'::jsonb);
END;
$function$;

REVOKE ALL ON FUNCTION public.rpc_reporting_processed_returns(timestamptz, timestamptz, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_reporting_processed_returns(timestamptz, timestamptz, text, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.rpc_reporting_margins(timestamptz, timestamptz, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_reporting_margins(timestamptz, timestamptz, boolean, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.rpc_reporting_processing_fees(p_start_date timestamp with time zone, p_end_date timestamp with time zone, p_include_historical boolean DEFAULT false, p_brand_slug text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_brand_id uuid := public.reporting_brand_id(p_brand_slug);
BEGIN
  -- Estimate fees from the configured rates and external tender only; gift-card credit is not a gateway charge.
  RETURN COALESCE((
    SELECT jsonb_agg(to_jsonb(result) ORDER BY result.currency)
    FROM (
      SELECT o.currency, COALESCE(sum(
        GREATEST(LEAST(GREATEST(COALESCE(o.advance_paid, 0), 0), COALESCE(o.total, 0)) - GREATEST(COALESCE(o.gift_card_paid, 0), 0), 0) * CASE
          WHEN lower(COALESCE(o.payment_method, '')) = 'card'
            THEN COALESCE(bs.card_processing_fee, 0) / 100
          WHEN lower(COALESCE(o.payment_method, '')) IN ('benefit', 'benefitpay', 'benefit_pay')
            THEN COALESCE(bs.benefit_processing_fee, 0) / 100
          ELSE 0 END), 0)::numeric AS processing_fees
      FROM public.orders o
      LEFT JOIN public.business_settings bs ON bs.brand_id = o.brand_id
      WHERE o.brand_id = v_brand_id
        AND o.created_at >= p_start_date AND o.created_at < p_end_date
        AND public.reporting_counts_order(o.status, p_include_historical)
      GROUP BY o.currency
    ) result
  ), '[]'::jsonb);
END;
$function$;

REVOKE ALL ON FUNCTION public.rpc_reporting_processing_fees(timestamptz, timestamptz, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_reporting_processing_fees(timestamptz, timestamptz, boolean, text) TO authenticated, service_role;

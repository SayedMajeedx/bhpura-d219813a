-- Scheduled drops publish existing hidden products, never a second catalogue.
CREATE TABLE public.collection_drops (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  title_ar text NOT NULL CHECK (length(title_ar) BETWEEN 1 AND 120),
  title_en text NOT NULL CHECK (length(title_en) BETWEEN 1 AND 120),
  product_ids uuid[] NOT NULL CHECK (cardinality(product_ids) BETWEEN 1 AND 50),
  teaser_url text,
  launch_at timestamptz NOT NULL,
  published_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX collection_drops_due ON public.collection_drops(launch_at)
  WHERE published_at IS NULL AND cancelled_at IS NULL;
CREATE INDEX collection_drops_brand ON public.collection_drops(brand_id, launch_at);
CREATE TABLE public.collection_drop_waitlist (
  drop_id uuid NOT NULL REFERENCES public.collection_drops(id) ON DELETE CASCADE,
  phone text NOT NULL CHECK (phone ~ '^[1-9][0-9]{7,14}$'),
  lang text NOT NULL CHECK (lang IN ('ar','en')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(drop_id, phone)
);
ALTER TABLE public.collection_drops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collection_drop_waitlist ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.collection_drops, public.collection_drop_waitlist FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.collection_drops, public.collection_drop_waitlist TO service_role;

CREATE FUNCTION public.schedule_collection_drop(p_brand_id uuid, p_title_ar text, p_title_en text,
  p_launch_at timestamptz, p_product_ids uuid[], p_teaser_product uuid DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid; v_count integer; v_teaser text;
BEGIN
  IF auth.uid() IS NULL OR public.can_access_brand(p_brand_id) IS NOT TRUE OR public.has_permission('manage_inventory') IS NOT TRUE THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;
  IF p_launch_at IS NULL OR p_launch_at <= now() OR p_launch_at > now() + interval '1 year'
     OR coalesce(cardinality(p_product_ids),0) NOT BETWEEN 1 AND 50
     OR coalesce(length(btrim(p_title_ar)),0) NOT BETWEEN 1 AND 120
     OR coalesce(length(btrim(p_title_en)),0) NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION 'DROP_INVALID'; END IF;
  -- Lock in deterministic order: competing schedules and ordinary edits cannot claim the same product.
  PERFORM id FROM public.products WHERE brand_id = p_brand_id AND id = ANY(p_product_ids) ORDER BY id FOR UPDATE;
  SELECT count(*) INTO v_count FROM public.products WHERE brand_id = p_brand_id AND id = ANY(p_product_ids)
    AND is_active IS FALSE AND archived_at IS NULL AND item_kind IS DISTINCT FROM 'service' AND is_package IS NOT TRUE;
  IF v_count <> cardinality(p_product_ids) THEN RAISE EXCEPTION 'DROP_HIDDEN_PRODUCTS_ONLY'; END IF;
  IF EXISTS (SELECT 1 FROM public.collection_drops WHERE brand_id = p_brand_id AND cancelled_at IS NULL
      AND published_at IS NULL AND product_ids && p_product_ids) THEN RAISE EXCEPTION 'DROP_ALREADY_SCHEDULED'; END IF;
  IF p_teaser_product IS NOT NULL THEN
    IF NOT p_teaser_product = ANY(p_product_ids) THEN RAISE EXCEPTION 'DROP_INVALID'; END IF;
    SELECT image_url INTO v_teaser FROM public.products WHERE id = p_teaser_product AND brand_id = p_brand_id;
    IF v_teaser IS NULL OR v_teaser !~ '^https://' THEN RAISE EXCEPTION 'DROP_TEASER_INVALID'; END IF;
  END IF;
  -- A piece the stock trigger hid at zero would be shown again when stock arrives; the guard below would
  -- then refuse the stock itself. From here the launch decides when it shows.
  UPDATE public.products SET auto_deactivated_out_of_stock = false
    WHERE brand_id = p_brand_id AND id = ANY(p_product_ids) AND auto_deactivated_out_of_stock IS TRUE;
  INSERT INTO public.collection_drops(brand_id,title_ar,title_en,launch_at,product_ids,teaser_url)
  VALUES(p_brand_id,btrim(p_title_ar),btrim(p_title_en),p_launch_at,p_product_ids,v_teaser) RETURNING id INTO v_id;
  RETURN v_id;
END $$;

-- A scheduled piece cannot be accidentally published by any inventory surface.
CREATE FUNCTION public.guard_collection_drop_product() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.is_active IS TRUE AND OLD.is_active IS NOT TRUE AND EXISTS (
    SELECT 1 FROM public.collection_drops WHERE brand_id = NEW.brand_id AND NEW.id = ANY(product_ids)
      AND published_at IS NULL AND cancelled_at IS NULL
  ) THEN RAISE EXCEPTION 'DROP_PRODUCT_SCHEDULED'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_collection_drop_product BEFORE UPDATE OF is_active ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.guard_collection_drop_product();

CREATE FUNCTION public.cancel_collection_drop(p_brand_id uuid, p_drop_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR public.can_access_brand(p_brand_id) IS NOT TRUE OR public.has_permission('manage_inventory') IS NOT TRUE THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  UPDATE public.collection_drops SET cancelled_at = now() WHERE id = p_drop_id AND brand_id = p_brand_id
    AND published_at IS NULL AND cancelled_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'DROP_NOT_PENDING'; END IF;
END $$;

-- The timestamp and visibility commit together. Archived or deleted pieces stay unavailable.
CREATE FUNCTION public.publish_due_collection_drop_internal(p_drop_id uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d record;
BEGIN
  SELECT id,brand_id,product_ids INTO d FROM public.collection_drops WHERE id = p_drop_id
    AND launch_at <= now() AND published_at IS NULL AND cancelled_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  UPDATE public.collection_drops SET published_at = now() WHERE id = d.id;
  UPDATE public.products SET is_active = true WHERE brand_id = d.brand_id AND id = ANY(d.product_ids)
    AND archived_at IS NULL AND item_kind IS DISTINCT FROM 'service' AND is_package IS NOT TRUE;
  RETURN true;
END $$;

CREATE FUNCTION public.release_collection_drops() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d record; released integer := 0;
BEGIN
  FOR d IN SELECT id, brand_id, product_ids FROM public.collection_drops
    WHERE launch_at <= now() AND published_at IS NULL AND cancelled_at IS NULL
    ORDER BY launch_at LIMIT 100 FOR UPDATE SKIP LOCKED LOOP
    BEGIN
      IF public.publish_due_collection_drop_internal(d.id) THEN released := released + 1; END IF;
    EXCEPTION WHEN OTHERS THEN
      -- A broken product in one store must not block all other due launches. The drop stays pending.
      RAISE WARNING 'Collection drop % could not publish (%).', d.id, SQLSTATE;
    END;
  END LOOP;
  RETURN released;
END $$;

-- Staff recovery if the scheduler is delayed; this never publishes before the stored time.
CREATE FUNCTION public.publish_due_collection_drop(p_brand_id uuid,p_drop_id uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR public.can_access_brand(p_brand_id) IS NOT TRUE OR public.has_permission('manage_inventory') IS NOT TRUE THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.collection_drops WHERE id = p_drop_id AND brand_id = p_brand_id) THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  RETURN public.publish_due_collection_drop_internal(p_drop_id);
END $$;

-- No unpublished product ids or contact information ever leave this public function.
CREATE FUNCTION public.storefront_collection_drops(p_slug text, p_drop_id uuid DEFAULT NULL) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(jsonb_agg(x ORDER BY x->>'launch_at'), '[]'::jsonb) FROM (
    SELECT jsonb_build_object('id', d.id, 'title_ar',d.title_ar,'title_en',d.title_en,
      'teaser_url',d.teaser_url,'launch_at',d.launch_at,'published_at',d.published_at,
      'products', CASE WHEN d.published_at IS NULL THEN '[]'::jsonb ELSE coalesce((
        SELECT jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'name_ar',p.name_ar,'name_en',p.name_en,'image_url',p.image_url))
        FROM public.products p WHERE p.brand_id = d.brand_id AND p.id = ANY(d.product_ids) AND p.is_active IS TRUE
          AND p.archived_at IS NULL), '[]'::jsonb) END) AS x
    FROM public.collection_drops d JOIN public.brands b ON b.id = d.brand_id
    WHERE b.slug = p_slug AND b.is_active IS TRUE AND d.cancelled_at IS NULL
      AND (p_drop_id IS NULL OR d.id = p_drop_id)
      AND (d.published_at IS NULL OR d.published_at > now() - interval '14 days')
    ORDER BY (d.published_at IS NULL) DESC,
      CASE WHEN d.published_at IS NULL THEN d.launch_at END ASC,
      CASE WHEN d.published_at IS NOT NULL THEN d.launch_at END DESC LIMIT 8
  ) q;
$$;

-- Called only by the rate-limited server endpoint. One phone per drop, capped per drop.
CREATE FUNCTION public.join_collection_drop(p_slug text, p_drop_id uuid, p_phone text, p_lang text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF p_phone IS NULL OR p_phone !~ '^[1-9][0-9]{7,14}$' OR p_lang IS NULL OR p_lang NOT IN ('ar','en') THEN RETURN false; END IF;
  PERFORM d.id FROM public.collection_drops d JOIN public.brands b ON b.id = d.brand_id
    WHERE b.slug = p_slug AND b.is_active IS TRUE AND d.id = p_drop_id AND d.cancelled_at IS NULL
      AND d.published_at IS NULL AND d.launch_at > now() FOR UPDATE OF d;
  IF NOT FOUND THEN RETURN false; END IF;
  IF EXISTS (SELECT 1 FROM public.collection_drop_waitlist WHERE drop_id = p_drop_id AND phone = p_phone) THEN RETURN true; END IF;
  IF (SELECT count(*) FROM public.collection_drop_waitlist WHERE drop_id = p_drop_id) >= 5000 THEN RETURN false; END IF;
  INSERT INTO public.collection_drop_waitlist(drop_id,phone,lang) VALUES(p_drop_id,p_phone,p_lang) ON CONFLICT DO NOTHING;
  RETURN true;
END $$;

CREATE FUNCTION public.admin_collection_drops(p_brand_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR public.can_access_brand(p_brand_id) IS NOT TRUE OR public.has_permission('manage_inventory') IS NOT TRUE THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  RETURN coalesce((SELECT jsonb_agg(to_jsonb(d) || jsonb_build_object(
    'waitlist_count',(SELECT count(*) FROM public.collection_drop_waitlist w WHERE w.drop_id = d.id),
    'orders_count',(SELECT count(DISTINCT i.order_id) FROM public.order_items i JOIN public.orders o ON o.id = i.order_id AND o.brand_id = i.brand_id
      WHERE i.brand_id = d.brand_id AND i.product_id = ANY(d.product_ids) AND d.published_at IS NOT NULL
      AND o.created_at >= d.published_at AND lower(coalesce(o.status,'')) NOT IN ('draft','failed','voided','cancelled','canceled'))
    ) ORDER BY d.launch_at DESC) FROM (SELECT * FROM public.collection_drops WHERE brand_id = p_brand_id ORDER BY launch_at DESC LIMIT 100) d), '[]'::jsonb);
END $$;

-- Contact data is requested only for one drop, one bounded page, and one authorized staff member.
CREATE FUNCTION public.admin_collection_drop_contacts(p_brand_id uuid,p_drop_id uuid,p_offset integer) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR public.can_access_brand(p_brand_id) IS NOT TRUE OR public.has_permission('manage_inventory') IS NOT TRUE
     OR public.has_permission('manage_customers') IS NOT TRUE THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.collection_drops WHERE id = p_drop_id AND brand_id = p_brand_id) THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  RETURN coalesce((SELECT jsonb_agg(to_jsonb(w) - 'drop_id' ORDER BY w.joined_at,w.phone) FROM (
    SELECT * FROM public.collection_drop_waitlist WHERE drop_id = p_drop_id ORDER BY joined_at,phone
    LIMIT 25 OFFSET greatest(0,least(coalesce(p_offset,0),5000))
  ) w), '[]'::jsonb);
END $$;

REVOKE ALL ON FUNCTION public.schedule_collection_drop(uuid,text,text,timestamptz,uuid[],uuid), public.cancel_collection_drop(uuid,uuid),
  public.guard_collection_drop_product(), public.release_collection_drops(), public.storefront_collection_drops(text,uuid),
  public.join_collection_drop(text,uuid,text,text), public.admin_collection_drops(uuid),
  public.publish_due_collection_drop_internal(uuid),public.publish_due_collection_drop(uuid,uuid),
  public.admin_collection_drop_contacts(uuid,uuid,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.schedule_collection_drop(uuid,text,text,timestamptz,uuid[],uuid), public.cancel_collection_drop(uuid,uuid),
  public.admin_collection_drops(uuid),public.publish_due_collection_drop(uuid,uuid),public.admin_collection_drop_contacts(uuid,uuid,integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.storefront_collection_drops(text,uuid) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.release_collection_drops(), public.join_collection_drop(text,uuid,text,text) TO service_role;
DO $$ BEGIN
  IF to_regclass('cron.job') IS NOT NULL THEN
    PERFORM cron.schedule('collection_drops_release', '* * * * *', 'SELECT public.release_collection_drops();');
  END IF;
END $$;

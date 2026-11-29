-- A partner shop's own numbering of the pieces it holds (the owner's request of 2026-11-29: RA
-- Boutique's system asks every piece as PL00156, three digits for the model and two for the
-- size). A partner keeps the code it is given until the store sets a prefix for it
-- (`incubators.code_prefix`); from then on every piece it holds is coded
--   prefix || model (3 digits, a number of its own for each product in each colour) || size (2)
-- by the database, whatever a screen sends, so a send, a move, a return and the numbering of the
-- store's own codes all give the same code. Our own code stays on the size (`product_variants.sku`);
-- this is only the partner's (`incubator_inventory.external_code`).
--
-- A model's number is the partner's for good (`incubator_code_models`): a piece that leaves and
-- comes back has the same code, and a new model takes the next number. Setting the prefix numbers
-- the models the partner already has in the order of their names (diacritics aside), then its
-- colour, and recodes every line; a transfer's sheets already made keep the codes of that day.

-- 1. The partner's settings -------------------------------------------------------------------

ALTER TABLE public.incubators
  ADD COLUMN IF NOT EXISTS code_prefix text,
  ADD COLUMN IF NOT EXISTS sheet_category text;

ALTER TABLE public.incubators
  DROP CONSTRAINT IF EXISTS incubators_code_prefix_shape,
  ADD CONSTRAINT incubators_code_prefix_shape
    CHECK (code_prefix IS NULL OR code_prefix ~ '^[A-Z0-9]{1,6}$'),
  DROP CONSTRAINT IF EXISTS incubators_sheet_category_length,
  ADD CONSTRAINT incubators_sheet_category_length
    CHECK (sheet_category IS NULL OR char_length(sheet_category) <= 60);

COMMENT ON COLUMN public.incubators.code_prefix IS
  'Letters or digits the partner''s codes start with; set, the database codes every piece the partner holds as prefix + model (3 digits) + size (2 digits). Null: the partner keeps the codes it is given.';
COMMENT ON COLUMN public.incubators.sheet_category IS
  'What the Category column of the partner''s own import sheet says (null: the store''s name).';

-- 2. Each model's number at a partner ---------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.incubator_code_models (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL,
  incubator_id uuid NOT NULL REFERENCES public.incubators(id) ON DELETE CASCADE,
  product_id uuid NOT NULL,
  color_key text NOT NULL DEFAULT '',
  serial integer NOT NULL CHECK (serial > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (incubator_id, product_id, color_key),
  UNIQUE (incubator_id, serial)
);

COMMENT ON TABLE public.incubator_code_models IS
  'A product in one colour and its model number at a partner shop that numbers its codes; written only by the database.';

-- Read by the database alone: the screens read the codes on the partner's lines.
ALTER TABLE public.incubator_code_models ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.incubator_code_models FROM anon, authenticated;

-- 3. The rules --------------------------------------------------------------------------------

-- A colour as a model's key: the same colour however it is spaced or cased.
CREATE OR REPLACE FUNCTION public.incubator_code_color_key(p_color text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $function$
  SELECT lower(regexp_replace(trim(COALESCE(p_color, '')), '\s+', ' ', 'g'));
$function$;

-- A size as two digits: a number as it is (56 -> 56, 8 -> 08), letter sizes by their order,
-- none (or one size for all) 00. Anything else cannot be coded: PARTNER_CODE_SIZE.
CREATE OR REPLACE FUNCTION public.incubator_code_size(p_size text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path TO 'public'
AS $function$
DECLARE
  v_size text := upper(regexp_replace(trim(COALESCE(p_size, '')), '\s+', '', 'g'));
BEGIN
  IF v_size = '' OR v_size IN ('قياسي', 'STANDARD', 'ONESIZE', 'FREESIZE', 'فريسايز') THEN
    RETURN '00';
  END IF;
  IF v_size ~ '^[0-9]{1,2}$' THEN
    RETURN lpad(v_size::integer::text, 2, '0');
  END IF;
  RETURN CASE v_size
    WHEN 'XS' THEN '01' WHEN 'S' THEN '02' WHEN 'M' THEN '03' WHEN 'L' THEN '04'
    WHEN 'XL' THEN '05' WHEN 'XXL' THEN '06' WHEN '2XL' THEN '06'
    WHEN 'XXXL' THEN '07' WHEN '3XL' THEN '07'
    ELSE NULL
  END;
END;
$function$;

-- A product's name as it is sorted for numbering: Arabic diacritics and tatweel left out.
CREATE OR REPLACE FUNCTION public.incubator_code_sort_name(p_name text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $function$
  SELECT regexp_replace(trim(COALESCE(p_name, '')), '[ً-ْـ]', '', 'g');
$function$;

-- A model's number at a partner: the one it has, else the next one.
CREATE OR REPLACE FUNCTION public.incubator_code_model_serial(
  p_incubator_id uuid, p_product_id uuid, p_color text
) RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_key text := public.incubator_code_color_key(p_color);
  v_serial integer;
  v_brand uuid;
BEGIN
  SELECT serial INTO v_serial FROM public.incubator_code_models
  WHERE incubator_id = p_incubator_id AND product_id = p_product_id AND color_key = v_key;
  IF v_serial IS NOT NULL THEN
    RETURN v_serial;
  END IF;
  -- One number at a time per partner.
  PERFORM pg_advisory_xact_lock(hashtext('incubator_code_models:' || p_incubator_id::text));
  SELECT serial INTO v_serial FROM public.incubator_code_models
  WHERE incubator_id = p_incubator_id AND product_id = p_product_id AND color_key = v_key;
  IF v_serial IS NOT NULL THEN
    RETURN v_serial;
  END IF;
  SELECT brand_id INTO v_brand FROM public.incubators WHERE id = p_incubator_id;
  INSERT INTO public.incubator_code_models (brand_id, incubator_id, product_id, color_key, serial)
  SELECT v_brand, p_incubator_id, p_product_id, v_key, COALESCE(max(serial), 0) + 1
  FROM public.incubator_code_models WHERE incubator_id = p_incubator_id
  RETURNING serial INTO v_serial;
  RETURN v_serial;
END;
$function$;

-- A size's code at a partner that numbers its codes; null for a partner that does not.
CREATE OR REPLACE FUNCTION public.incubator_piece_code(p_incubator_id uuid, p_variant_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_prefix text;
  v_product uuid;
  v_size text;
  v_color text;
  v_size_code text;
  v_serial integer;
BEGIN
  SELECT code_prefix INTO v_prefix FROM public.incubators WHERE id = p_incubator_id;
  IF v_prefix IS NULL THEN
    RETURN NULL;
  END IF;
  SELECT product_id, size, color INTO v_product, v_size, v_color
  FROM public.product_variants WHERE id = p_variant_id;
  IF v_product IS NULL THEN
    RETURN NULL;
  END IF;
  v_size_code := public.incubator_code_size(v_size);
  IF v_size_code IS NULL THEN
    RAISE EXCEPTION 'PARTNER_CODE_SIZE:%', p_variant_id;
  END IF;
  v_serial := public.incubator_code_model_serial(p_incubator_id, v_product, v_color);
  RETURN v_prefix || lpad(v_serial::text, 3, '0') || v_size_code;
END;
$function$;

-- 4. Every line a numbering partner holds wears its code ----------------------------------------

CREATE OR REPLACE FUNCTION public.incubator_inventory_numbered_code()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_code text;
BEGIN
  v_code := public.incubator_piece_code(NEW.incubator_id, NEW.variant_id);
  IF v_code IS NOT NULL THEN
    NEW.external_code := v_code;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_incubator_inventory_numbered_code ON public.incubator_inventory;
CREATE TRIGGER trg_incubator_inventory_numbered_code
  BEFORE INSERT OR UPDATE OF external_code, variant_id, incubator_id
  ON public.incubator_inventory
  FOR EACH ROW EXECUTE FUNCTION public.incubator_inventory_numbered_code();

-- Setting (or changing) a partner's prefix numbers the models it already has, by name, then
-- colour, and recodes every line it holds. Models that have a number keep it.
CREATE OR REPLACE FUNCTION public.incubators_number_existing_codes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_model record;
BEGIN
  IF NEW.code_prefix IS NULL OR NEW.code_prefix IS NOT DISTINCT FROM OLD.code_prefix THEN
    RETURN NEW;
  END IF;
  -- In name order, then colour.
  FOR v_model IN
    SELECT m.product_id, m.color FROM (
      SELECT DISTINCT ON (v.product_id, public.incubator_code_color_key(v.color))
        v.product_id, v.color,
        public.incubator_code_sort_name(COALESCE(p.name_ar, p.name, p.name_en)) AS sort_name,
        public.incubator_code_color_key(v.color) AS color_key
      FROM public.incubator_inventory ii
      JOIN public.product_variants v ON v.id = ii.variant_id
      JOIN public.products p ON p.id = v.product_id
      WHERE ii.incubator_id = NEW.id
      ORDER BY v.product_id, public.incubator_code_color_key(v.color)
    ) m
    ORDER BY m.sort_name COLLATE "C", m.color_key COLLATE "C", m.product_id
  LOOP
    PERFORM public.incubator_code_model_serial(NEW.id, v_model.product_id, v_model.color);
  END LOOP;
  -- The line trigger writes each code (an UPDATE of external_code fires it).
  UPDATE public.incubator_inventory SET external_code = NULL WHERE incubator_id = NEW.id;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_incubators_number_existing_codes ON public.incubators;
CREATE TRIGGER trg_incubators_number_existing_codes
  AFTER UPDATE OF code_prefix ON public.incubators
  FOR EACH ROW EXECUTE FUNCTION public.incubators_number_existing_codes();

-- 5. Only the database calls these ------------------------------------------------------------

REVOKE ALL ON FUNCTION public.incubator_code_model_serial(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.incubator_piece_code(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.incubator_inventory_numbered_code() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.incubators_number_existing_codes() FROM PUBLIC, anon, authenticated;

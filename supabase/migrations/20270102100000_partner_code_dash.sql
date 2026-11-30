-- A numbering partner's code has a dash before the size (RA Boutique's word of 2026-11-30: its
-- system asks a piece as PL001-56, not PL00156). Only how the code is written changes: the
-- prefix, the model's number (three digits, the partner's for good) and the size (two digits)
-- are as migration 20270101100000 gave them, so every piece keeps its model and size.
--
-- Every piece a numbering partner holds is written again in the new shape: the line trigger
-- (`trg_incubator_inventory_numbered_code`) writes each code when external_code is updated. A
-- transfer's sheets already made keep the codes of their day; a numbering partner's sheets name
-- each piece by its code there today, so they read the new shape.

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
  RETURN v_prefix || lpad(v_serial::text, 3, '0') || '-' || v_size_code;
END;
$function$;

REVOKE ALL ON FUNCTION public.incubator_piece_code(uuid, uuid) FROM PUBLIC, anon, authenticated;

COMMENT ON COLUMN public.incubators.code_prefix IS
  'Letters or digits the partner''s codes start with; set, the database codes every piece the partner holds as prefix + model (3 digits) + "-" + size (2 digits), PL001-56. Null: the partner keeps the codes it is given.';

-- Every numbering partner's pieces, in the new shape.
UPDATE public.incubator_inventory ii
SET external_code = NULL
FROM public.incubators i
WHERE i.id = ii.incubator_id AND i.code_prefix IS NOT NULL;

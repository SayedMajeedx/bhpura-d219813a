-- Shoppers can maintain their own measurements, but cannot verify them as staff.
-- A change to measurements or tailoring preferences invalidates an earlier verification.
DROP POLICY IF EXISTS "customers_read_own_fit_passport" ON public.customer_fit_passports;
CREATE POLICY "customers_read_own_fit_passport" ON public.customer_fit_passports
  FOR SELECT TO authenticated
  USING (customer_id IN (
    SELECT c.id FROM public.customers c
    WHERE c.auth_user_id = (SELECT auth.uid()) AND c.brand_id = customer_fit_passports.brand_id
  ));

CREATE OR REPLACE FUNCTION public.guard_fit_passport_customer_verification()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR public.can_access_brand(NEW.brand_id) IS TRUE THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.verified_at := NULL;
    NEW.verified_by := NULL;
    NEW.version := 1;
  ELSE
    IF ROW(NEW.id, NEW.brand_id, NEW.customer_id) IS DISTINCT FROM ROW(OLD.id, OLD.brand_id, OLD.customer_id) THEN
      RAISE EXCEPTION 'FIT_PASSPORT_IDENTITY_IMMUTABLE';
    END IF;
    NEW.version := OLD.version;
    IF ROW(NEW.measurements, NEW.fit_preference, NEW.preferred_length_unit, NEW.tailoring_notes, NEW.consent_to_store)
      IS DISTINCT FROM ROW(OLD.measurements, OLD.fit_preference, OLD.preferred_length_unit, OLD.tailoring_notes, OLD.consent_to_store) THEN
      NEW.verified_at := NULL;
      NEW.verified_by := NULL;
    ELSE
      NEW.verified_at := OLD.verified_at;
      NEW.verified_by := OLD.verified_by;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_fit_passport_customer_verification() FROM PUBLIC, anon, authenticated;

-- BEFORE triggers run alphabetically: this guard runs before the existing version trigger.
CREATE TRIGGER trg_fit_passport_guard_verification
  BEFORE INSERT OR UPDATE ON public.customer_fit_passports
  FOR EACH ROW EXECUTE FUNCTION public.guard_fit_passport_customer_verification();

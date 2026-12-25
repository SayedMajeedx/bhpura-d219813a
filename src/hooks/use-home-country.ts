import { useQuery } from "@tanstack/react-query";
import { businessSettingsQueries } from "@/lib/data/business-settings";
import { homeCountryOf } from "@/lib/home-country";

/**
 * A store's own country (`business_settings.store_country`), from the
 * settings row the admin already keeps in its cache; null until it is known.
 */
export function useHomeCountry(brandId: string | null | undefined): string | null {
  const { data } = useQuery({
    ...businessSettingsQueries.detail(brandId ?? ""),
    enabled: Boolean(brandId),
  });
  return data ? homeCountryOf(data) : null;
}

import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { TablesInsert } from "@/integrations/supabase/types";

export const fitPassportKey = (brandId: string, customerId?: string) =>
  ["storefront-fit-passport", brandId, customerId] as const;

export const fitPassportQuery = (brandId: string, customerId?: string, enabled = true) =>
  queryOptions({
    queryKey: fitPassportKey(brandId, customerId),
    enabled: Boolean(brandId && customerId && enabled),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("customer_fit_passports")
        .select(
          "measurements,fit_preference,preferred_length_unit,tailoring_notes,consent_to_store,verified_at,version",
        )
        .eq("brand_id", brandId)
        .eq("customer_id", customerId!)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

type PassportWrite = Pick<
  TablesInsert<"customer_fit_passports">,
  | "brand_id"
  | "customer_id"
  | "measurements"
  | "fit_preference"
  | "preferred_length_unit"
  | "tailoring_notes"
  | "consent_to_store"
>;

export async function saveFitPassport(values: PassportWrite) {
  const { data, error } = await supabase
    .from("customer_fit_passports")
    .upsert(values, {
      onConflict: "brand_id,customer_id",
    })
    .select("version")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("MEASUREMENTS_NOT_SAVED");
}

export function convertFitValue(value: string | number, from: "in" | "cm", to: "in" | "cm") {
  if (from === to || !String(value).trim() || !Number.isFinite(Number(value))) return value;
  return Number((Number(value) * (to === "cm" ? 2.54 : 1 / 2.54)).toFixed(3));
}

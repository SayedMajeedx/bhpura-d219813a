import { queryOptions } from "@tanstack/react-query";
import { publicSupabase, supabase } from "@/integrations/supabase/client";
import type { AdminDrop, DropContact, PublicDrop } from "./drops";

type Rpc = (
  fn: string,
  args: Record<string, unknown>,
) => Promise<{ data: unknown; error: { message: string } | null }>;

async function call<T>(client: typeof supabase, fn: string, args: Record<string, unknown>) {
  const { data, error } = await (client.rpc as unknown as Rpc)(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export const dropQueries = {
  admin: (brandId: string) =>
    queryOptions({
      queryKey: ["collection-drops", brandId],
      queryFn: () => call<AdminDrop[]>(supabase, "admin_collection_drops", { p_brand_id: brandId }),
      refetchInterval: 30_000,
    }),
  contacts: (brandId: string, dropId: string, page: number) =>
    queryOptions({
      queryKey: ["collection-drops", brandId, "contacts", dropId, page],
      queryFn: () =>
        call<DropContact[]>(supabase, "admin_collection_drop_contacts", {
          p_brand_id: brandId,
          p_drop_id: dropId,
          p_offset: page * 25,
        }),
      staleTime: 15_000,
    }),
  public: (slug: string, id?: string) =>
    queryOptions({
      queryKey: ["storefront", slug, "collection-drops", id ?? "all"],
      queryFn: () =>
        call<PublicDrop[]>(publicSupabase, "storefront_collection_drops", {
          p_slug: slug,
          p_drop_id: id ?? null,
        }),
      staleTime: 15_000,
      refetchInterval: (q) => (q.state.data?.some((d) => !d.published_at) ? 15_000 : false),
      retry: false,
    }),
};

export function scheduleDrop(
  brandId: string,
  input: {
    titleAr: string;
    titleEn: string;
    launchAt: string;
    ids: string[];
    teaser: string | null;
  },
) {
  return call<string>(supabase, "schedule_collection_drop", {
    p_brand_id: brandId,
    p_title_ar: input.titleAr,
    p_title_en: input.titleEn,
    p_launch_at: input.launchAt,
    p_product_ids: input.ids,
    p_teaser_product: input.teaser,
  });
}

export function cancelDrop(brandId: string, id: string) {
  return call<void>(supabase, "cancel_collection_drop", { p_brand_id: brandId, p_drop_id: id });
}

export function publishDueDrop(brandId: string, id: string) {
  return call<boolean>(supabase, "publish_due_collection_drop", {
    p_brand_id: brandId,
    p_drop_id: id,
  });
}

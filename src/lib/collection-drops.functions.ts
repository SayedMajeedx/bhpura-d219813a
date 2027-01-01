import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { allowTry, clientIp } from "@/lib/request-tries";
import { phoneProblem } from "@/lib/phone";

const input = z.object({
  slug: z.string().min(1).max(64),
  id: z.string().uuid(),
  phone: z.string().regex(/^[1-9][0-9]{7,14}$/),
  lang: z.enum(["ar", "en"]),
  consent: z.literal(true),
});

export const joinDrop = createServerFn({ method: "POST" })
  .validator((data: unknown) => input.parse(data))
  .handler(async ({ data }): Promise<{ ok: boolean }> => {
    if (!allowTry(`drop-join:${clientIp()}`, Date.now(), 10) || phoneProblem(`+${data.phone}`))
      return { ok: false };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: joined, error } = await (
      supabaseAdmin.rpc as unknown as (
        fn: string,
        args: Record<string, unknown>,
      ) => Promise<{ data: unknown; error: unknown }>
    )("join_collection_drop", {
      p_slug: data.slug,
      p_drop_id: data.id,
      p_phone: data.phone,
      p_lang: data.lang,
    });
    return { ok: !error && joined === true };
  });

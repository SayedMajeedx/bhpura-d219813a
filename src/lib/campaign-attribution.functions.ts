import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

/** A checkout capability proves the order belongs to the caller; only the server can link it. */
export const linkCheckoutVisit = createServerFn({ method: "POST" })
  .validator((data: unknown) =>
    z
      .object({
        orderId: z.string().uuid(),
        brandId: z.string().uuid(),
        sessionId: z.string().uuid(),
        confirmationToken: z.string().min(8).max(200),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.rpc("link_storefront_order_visit", {
      p_order_id: data.orderId,
      p_brand_id: data.brandId,
      p_session: data.sessionId,
      p_confirmation_token: data.confirmationToken,
    });
    return { ok: !error };
  });

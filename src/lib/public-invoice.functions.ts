import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { variantSpecs } from "@/lib/order-variant-specs";
import { invoiceDepositPercent } from "@/lib/bookings/deposit";
import { storeShareImage, type ShareImageStore } from "@/lib/seo/share-image";

const inputSchema = z.object({ id: z.string().uuid() });

export const getPublicInvoice = createServerFn({ method: "GET" })
  .validator((data: unknown) => inputSchema.parse(data))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: order, error } = await (supabaseAdmin.from("orders") as any)
      .select(
        `
        id, invoice_number, order_date, created_at, language, status, fulfillment_status, payment_method, payment_status,
        currency, notes, fulfillment_method, subtotal, discount, promo_code, tax_amount,
        tax_rate, shipping, total, advance_paid, gift_card_paid, shipping_address_id, delivery_address_snapshot, user_id, brand_id,
        customer_name_snapshot, customer_email_snapshot, customer_phone_snapshot,
        branch_id, digital_delivery_channel, digital_delivery_contact,
        customers(name, phone, email, region),
        bookings(reference, event_date, starts_at, ends_at, location, deposit_amount),
        order_items(description, name_ar, name_en, quantity, unit_price, original_price, line_total, customization_total,
          customizations, custom_field_values, selected_variant, products(name, name_ar, name_en, variant_label_size_ar, variant_label_size_en, variant_label_color_ar, variant_label_color_en, variant_label_fabric_ar, variant_label_fabric_en), product_variants(size, color, fabric, duration_minutes))
      `,
      )
      .eq("public_invoice_token", data.id)
      .maybeSingle();
    if (error) {
      console.error("[getPublicInvoice] order query failed", error);
      throw new Error("Unable to load invoice");
    }
    if (!order) return null;

    const { data: settings } = await supabaseAdmin
      .from("business_settings")
      .select(
        "business_name, logo_url, logo_x, logo_y, logo_width, logo_height, logo_size, font_size, address, phone, email, vat_number, currency, footer_note, primary_color, background_color, text_color, font_family, font_url, invoice_template, invoice_secondary_color, invoice_show_business_details, invoice_show_business_name, invoice_show_customer_contact, invoice_show_fulfillment, invoice_show_notes, invoice_show_terms, invoice_terms_ar, invoice_terms_en, invoice_title_en, invoice_title_ar, invoice_arabic_font_family, invoice_status_paid_color, invoice_status_unpaid_color, invoice_status_progress_color, invoice_table_header_bg, invoice_table_header_fg, invoice_divider_color, store_vertical, order_number_prefix, order_number_digits",
      )
      .eq("brand_id", order.brand_id)
      .maybeSingle();

    // For the link preview only: what the page needs, and nothing of these rows goes to the browser.
    const [{ data: store }, { data: shareSettings }] = await Promise.all([
      supabaseAdmin
        .from("brands")
        .select("name_en, name_ar, logo_url, hero_media")
        .eq("id", order.brand_id)
        .maybeSingle(),
      supabaseAdmin
        .from("business_settings")
        .select("homepage_editorial_sections")
        .eq("brand_id", order.brand_id)
        .maybeSingle(),
    ]);

    const { data: brandAddons } = await (supabaseAdmin.from("brand_addons") as any)
      .select("addon_id, status")
      .eq("brand_id", order.brand_id)
      .eq("status", "installed");

    let shippingAddress: any = order.delivery_address_snapshot ?? null;
    if (!shippingAddress && order.shipping_address_id) {
      const { data: addr } = await supabaseAdmin
        .from("customer_addresses")
        .select(
          "label, region, block, road, house, flat, floor, landmark, formatted_address, latitude, longitude, place_id, delivery_notes, is_default",
        )
        .eq("id", order.shipping_address_id)
        .maybeSingle();
      shippingAddress = addr ?? null;
    }

    // An appointment's time is shown in the store's timezone.
    // Its booking terms (the store's booking policy and deposit) go with it.
    let bookingTimezone: string | null = null;
    let bookingDepositPercent = 0;
    let bookingPolicy: {
      balance_due_days: number | null;
      reschedule_months: number | null;
      deposit_refundable: boolean;
      terms_en: string | null;
      terms_ar: string | null;
    } | null = null;
    if (Array.isArray(order.bookings) && order.bookings.length > 0) {
      const { data: bookingRules } = await supabaseAdmin
        .from("booking_settings")
        .select("timezone, deposit_percent")
        .eq("brand_id", order.brand_id)
        .maybeSingle();
      bookingTimezone = bookingRules?.timezone ?? null;
      // The deposit is named only when this booking took one (a transfer or cash pays in full).
      bookingDepositPercent = invoiceDepositPercent(
        order.bookings[0],
        bookingRules?.deposit_percent,
      );
      const { data: policy } = await supabaseAdmin
        .from("booking_policies")
        .select("balance_due_days, reschedule_months, deposit_refundable, terms_en, terms_ar")
        .eq("brand_id", order.brand_id)
        .maybeSingle();
      bookingPolicy = policy ?? null;
    }

    let branch: any = null;
    if (order.branch_id) {
      const { data: selectedBranch } = await supabaseAdmin
        .from("branches")
        .select("name_ar, name_en, location_ar, location_en")
        .eq("id", order.branch_id)
        .eq("brand_id", order.brand_id)
        .maybeSingle();
      branch = selectedBranch ?? null;
    }

    // The query above is intentionally allowlisted. Never replace it with `*`:
    // new internal order fields must not become public automatically.
    // selected_variant is free-form JSON; older admin-created lines stored whole
    // variant rows (cost price, stock). Only size, colour and fabric are public.
    const publicOrder = {
      ...order,
      order_items: (order.order_items ?? []).map((item: { selected_variant?: unknown }) => ({
        ...item,
        selected_variant: variantSpecs(item.selected_variant),
      })),
    };
    return {
      order: publicOrder,
      settings,
      storeName: store?.name_en || store?.name_ar || null,
      shareImage: storeShareImage({
        brand: {
          logo_url: store?.logo_url,
          hero_media: store?.hero_media as ShareImageStore["brand"]["hero_media"],
        },
        settings: {
          logo_url: settings?.logo_url,
          homepage_editorial_sections: shareSettings?.homepage_editorial_sections,
        },
      }),
      shippingAddress,
      branch,
      bookingTimezone,
      bookingDepositPercent,
      bookingPolicy,
      brandAddons: brandAddons ?? [],
    };
  });

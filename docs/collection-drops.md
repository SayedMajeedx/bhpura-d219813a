# Collection drops

Inventory → Drops schedules a set of existing, hidden products for publication. The inventory permission grants scheduling and cancellation; contact details additionally require `manage_customers`.

## Lifecycle

- Enter both collection titles, choose the local launch date/time (converted to an absolute UTC timestamp), and select 1–50 hidden products. A teaser image is optional and explicitly exposes the chosen product's cover; otherwise no product names, IDs or images are sent before launch.
- The public home page shows upcoming drops and recently released drops. Each has a focused shareable landing view (`?drop=<id>`) scoped to the store. The countdown is informational only. The database prevents early activation from the ordinary product editor, and the existing checkout rejects inactive products. The scheduler releases due drops every minute in a transaction; the actual publication timestamp controls the display. A staff recovery action is available only once the scheduled time arrives. Cancel leaves products hidden and unlocks their ordinary visibility switch.
- The waitlist requires a WhatsApp number in international format and an explicit opt-in for this launch. The server rate-limits requests and the database deduplicates numbers. Only staff with inventory and customer permissions can see contacts. After publication, staff can open a prefilled WhatsApp message and send it themselves; no external notification is sent automatically.
- The dashboard shows selected product count, unique waitlist count and non-cancelled orders containing these products created since publication. This is product-order activity, not launch-attributed revenue or campaign conversion.
- Archived or deleted products are not reactivated by the scheduler. Normal stock and checkout rules continue to apply.

## Deployment and verification

Apply `20270116100000_collection_drops.sql` in the normal migration pipeline. Verify the `collection_drops_release` pg_cron job is installed and runs once a minute, and that the function grants check passes against the deployed database. Test a hidden product in a staging brand: schedule, opt in, attempt an early ordinary activation (refused), observe automatic release, and purchase through the ordinary checkout. Verify cancellation and an overdue scheduler recovery separately. No checkout or inventory pricing rules are replaced.

VIP-only early **purchasing** is intentionally not implemented by this migration: a public active product is visible throughout the existing catalog and checkout. It needs a separate, server-enforced entitlement-aware catalog and order path, not an early activation of the public product or a client-only gate.

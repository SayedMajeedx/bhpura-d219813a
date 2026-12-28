# Phase 5 — Advanced order management

The December 25 audit's baseline is now partly obsolete. The merged Phase 4 tree already has parcel allocation and carrier tracking (migration 20270110100000), manual stage-update WhatsApp drafts, payment links for manual transfer receipts, staff copy/customer reorder, batch delivery notes and workshop sheets, and guest return requests. Do not duplicate these features. No WhatsApp API automation or native mobile work is in scope.

## 5A — Parcel dispatch safety (implemented locally)

- The staff parcel read scopes by brand and order and uses the paginated list read rather than a silent 50-parcel cutoff. An unavailable or inconsistent allocation blocks parcel mutations and active delivery-update drafts until the data can be verified.
- The order detail displays pieces recorded as dispatched and remaining. These are allocations, not evidence of delivery. A partial parcel produces a distinct bilingual manual WhatsApp draft with the known tracking links; failure/closed stages keep their existing messages. A new parcel set has a new draft request history. The label records a WhatsApp draft request rather than claiming a customer received it.
- The parcel dialog rejects fractional, negative, or stale quantities. Advancing the order stage is explicit, off by default, and offered only for the remaining pieces. Before advancing it re-reads the order and allocations, and requires the same active stage and complete recorded allocation. A failed refresh after a successful record is not presented as a failed parcel write. The database remains authoritative about permissions, stock, stage and payment.
- No migration is needed for 5A. No production records were edited. The read and stage change are still separate requests, so the fresh read reduces races but cannot make this operation atomic.

## 5B - Recorded shipment lifecycle and integrity (implemented locally)

- Migration `20270114100000_order_parcel_integrity.sql` serializes parcel changes with the order stage. The explicit parcel advance validates complete allocation under the parent order lock, delegates to the existing payment/stage RPC, and preserves separately recorded parcels on refusal.
- Duplicate/removed requests, closed orders, and edits that erase allocated pieces are protected. Local courier stage changes without parcels are unaffected; delivery is not inferred. No external carrier confirmation or WhatsApp integration is added. The migration is pending production application in 5E.

## 5C - Document workflows (implemented locally)

- Print together reads at most 50 selected orders in groups of five. The review reports every selected order (including filtered-out, unreadable, closed, draft, non-physical and incompatible orders); only eligible documents print after explicit confirmation. Staff see the store's actual order number format. No automatic stage, payment or inventory change is made.
- Delivery notes only instruct cash collection for an active order with a recorded cash method and valid amount. Other outstanding methods say to verify payment; historical closed notes do not instruct collection. Workshop batch printing excludes closed and already-dispatched orders; an audit event means print preview opened, not that physical paper was printed.
- Batch thermal receipts reuse the single receipt's document template, preserving stored order totals, individual order numbers, currency and order lines. The standard branded A4 invoice and its numbering remain unchanged; a combined A4 PDF and physical printer testing remain follow-up work.
- Staff copy reads the saved order and current product/variant catalog, rejects missing or archived catalog references and unknown prices, names skipped lines, prompts for review of custom answers, old extras and manual prices, and opens a new draft with current delivery fees. Old payments, order numbers and discounts are never copied. Custom pricing is not silently inferred. A copied draft still needs staff validation and saving.
- No additional database migration is needed for 5C.

## 5D - Customer self-service (implemented locally)

- Guest tracking verifies the full canonical phone captured with the order and the tenant's order number. An order without a phone snapshot now needs account access or store support; a later change to a customer profile never unlocks an old order. A changed lookup clears previously displayed personal order data. Existing per-worker rate limits remain, not distributed throttling.
- Guest returns show submitted return numbers and statuses and remaining eligible quantities, not internal notes. Ineligible, expired or unavailable policies cannot open a self-service request; category-specific, whole-order-only or photo-required policies need staff review. Signed-in customers have the same authoritative return boundary.
- Migration `20270115100000_customer_return_integrity.sql` removes anonymous RPC execution and direct customer header inserts, locks the parent order, validates inputs, enforces actual physical handover and a written policy, serializes quantities and avoids truncated return sequences. Staff retain their authorized override. No refunds, exchanges, stock moves or external messages are performed by the submission.
- Requests to change or cancel a guest order use the merchant's enabled WhatsApp contact only before preparation and while no parcels are recorded; the store must confirm. Pickup and failed delivery tracking labels are clearer. No WhatsApp API or automatic cancellation. Both Phase 5 migrations remain pending production application.

## Subsequent work (not implemented)

**5E - Review and release:** focused and full CI, production read-only verification and migration drift check. Any guest tracking exposure must contain only safe customer-facing order facts. No actual external notifications, refunds, payments or stock movements during validation.

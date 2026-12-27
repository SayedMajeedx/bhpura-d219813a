# Phase 3 — Marketing automation and growth

Scope: the web merchant admin and storefront. Native apps remain out of scope. Phase 2 was merged in PR #686; a merged commit is not proof of a successful production deployment.

## 3A — Content Studio 2.0 (editorial carousel opener)

- The offer carousel accepts optional merchant-written hook text. A blank hook preserves the existing offer-first presentation and older drafts. A nonblank hook adds a typography-led first slide in the store's existing palette and brand mark, with no offer name, price, discount, product imagery or sales CTA drawn on it. The original offer cover is the second slide; the merchant can edit its title to connect the idea to the offer.
- The caption starts with the same hook. Existing product selection, real photos, computed offer values, brand settings and order CTA are unchanged. At the Instagram 20-slide limit, the redundant price-list slide yields before any product or the closing CTA.
- The hook is editable in Arabic or English and is saved with the current draft settings. Brand-specific wording is merchant-authored, not inferred or imposed on other stores. No generated product image, logo, stock claim or offer is introduced.
- The pre-share check also warns when a manually selected piece is no longer purchasable, using the storefront's availability rule. Failed inventory or offer reads are reported as unverified, not as sold-out products.
- No migration or external provider is required. Regression tests exercise the planned slides, draft compatibility, and the text drawn for each format. Real-browser visual review is still required before release.

## 3B — Brand voice, hook ideas and campaign links

- The offer carousel shows editable editorial hook ideas in the selected caption voice: plural, Bahraini `ش`, or Gulf `ج`. Selecting an idea replaces only the hook (not product selection, offer copy, price or CTA); manually written hooks are not silently rewritten when the voice changes. The existing device-local voice preference is isolated by brand, including when the studio stays mounted while switching brands.
- A campaign-link card uses the existing dashboard link dialog and UTM convention. The destination is the creative's real public product page for a single product, the sale collection for multiple individually discounted and purchasable products, the full catalog for other multi-product posts, and the store home for greetings, ordering instructions and teasers. Hidden products are not linked. The chosen storefront language and canonical store domain are retained. A Studio link requires a valid campaign name before it can be copied.
- This is link preparation, not publishing or new attribution storage. Existing dashboard tracking is used; conversion measurement and reporting accuracy are the subject of 3C. No external account, sending permission, or migration is required.

## 3C - Campaign attribution and conversion measurement

- A changed explicitly tagged campaign/source starts a new visit in the same tab; untagged navigation keeps the current visit. Failed visit writes can retry. Consent customization is a draft until saved, preferences are isolated per brand, and marketing click IDs are stored only when marketing is allowed and scoped by brand.
- Migration `20270112100000_campaign_attribution.sql` adds a server-only, deduplicated order-to-visit link with the existing checkout confirmation capability, same-brand checkout session, fresh order and storefront channel checks. Session expiration deletes its links. Tracking failures do not fail orders; analytics has a bounded 1.5-second checkout wait. The merchant reported applying this migration and confirmed all six schema/access probes on 2026-12-27; migration-ledger alignment remains a release CI gate.
- The dashboard reports the top 30 campaign/source cohorts, including untagged sessions, product views, carts, checkout, browser purchase signals and database-linked placed orders. Historical purchase signals are not silently backfilled as orders. This is not paid revenue or ROAS, and orders without consent or a successful link cannot be assigned. The overall orders / visits metric remains an estimate rather than a matched session conversion rate.
- Coverage: real Postgres migration tests, tenant isolation, forged capability denial, duplicate and failed-order filtering, session cleanup, campaign rotation, retry, and dashboard rendering. Real-browser checks and full CI remain required before release.

## Next growth slices

- Content Studio follow-up: real-browser checks of the creative and selected brand assets before release.
- Phase 3D (deferred): automated WhatsApp communication requires WhatsApp API access, which the merchant does not currently have. Retain the existing manual messaging workflow. No automated sending is included in the Phase 3 release.

Phase 3 must pass focused regressions, code validation, full CI and deployment verification before release. No live configuration, provider spending or production data mutation is included in 3A.

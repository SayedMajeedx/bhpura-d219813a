# Two later items from the ease-of-use review: implementation brief

**For:** an AI coding agent working in this repository (Boutq OS, `bhpura-d219813a`).
**From:** the ease-of-use review of 2026-11-28 ("Boutq OS: making it easier to use"), item 9 of its
ranked plan, "Later". Items 1 to 8 are merged (PRs #643 to #653).
**Status:** approved to build by the owner. Two independent parts, **one pull request each**,
Part A first.

- **Part A. An "Offers & rewards" overview:** one page that says, in plain sentences, everything a
  shopper gets from the store today (automatic offers, promo codes, loyalty, gift cards, the review
  reward, booking offers) and how those combine, each with a link to where it is edited.
- **Part B. A home page per staff role:** a member of staff without the owner's finances lands on
  their own work (orders to prepare, appointments, returns for order staff; low stock and products
  needing attention for stock staff), not on the owner's figures. On a phone that work is the first
  screen.

Read this whole brief before starting. Read `AGENTS.md` (the repository's contributor guide) before
writing code: it is long, and its rules are enforced by tests.

---

## 0. Ground rules (apply to both parts)

These are the repository's own rules. Breaking one fails CI or the owner's review.

1. **Quality gate before every PR.** Run `npm run typecheck`, `npm run lint` (zero warnings),
   `npm run format:check` and `npm test` (or the files you touched, then the full suite once).
   - On this machine `npm run check` also lints untracked folders (`pura-reels/`, `pitch-deck/`,
     `audit-reports/`, …) that are not part of the repo and fail. Lint the files you changed
     instead: `npx eslint --max-warnings 0 <files>`.
   - CI has no Supabase environment. A test that lets real code build
     `@/integrations/supabase/client` passes locally (`.env`) and fails in CI. Mock the data
     layer; `vi.mock` needs both the relative path (`../src/lib/data/x`) and the `@/` alias.
2. **Ratchets** (`tests/maintainability-ratchet.test.ts`):
   - No new `as any`, `: any`, `@ts-ignore` or `eslint-disable`.
   - New files stay under 600 lines.
   - A file already over 1,000 lines must not grow at all. Before editing one, check
     `wc -l`. The dashboard route is about 430 lines; `src/routes/onboard.tsx` and
     `src/routes/_authenticated/admin.b.$slug.orders.$id.tsx` are frozen.
3. **Data access goes through `src/lib/data/`.** Screens call `useQuery(xxxQueries.foo(...))`,
   never `supabase.from(...)` or hand-built query keys. ESLint enforces this on most admin
   screens. Every list read is bounded or goes through `readAll`.
4. **Words:**
   - Every screen is bilingual (Arabic RTL and English). Write both, in plain owner's words,
     never system words or brochure language ("seamless", "effortless", "real-time
     analytics").
   - Money: `formatMoney(amount, currency, lang)` with the store's currency
     (`useStoreCurrency(brandId)`). Never write `BHD`, `د.ب` or `toFixed(3)` by hand.
   - Counts: `countOf(n, noun, lang)` / `arNoun(n, noun)` from `src/lib/arabic-count.ts`. Add a
     noun to `AR_NOUNS` if one is missing.
   - Errors in toasts: `getFriendlyErrorMessage(err, fallback)`, never `err.message`. A guard test
     fails on raw `err.message` in a toast.
5. **Design system:**
   - Semantic tokens only (`bg-primary`, `text-muted-foreground`, `text-warning`,
     `text-success`, `border-border`). No raw palette colours (`emerald-500`, `rose-50`) and no
     hex values.
   - Page headings use `AdminPageHeader` / `AdminPageAction` (`src/components/admin/`).
   - Admin tab bars use `SegmentTab` + `SEGMENT_TRACK` + `TabsPill`, or `TabsList`.
   - Pop-ups use `AppDialog` (`src/components/ui/app-dialog.tsx`), never a raw `DialogContent`.
   - Folds use `useDisclosure` + the `t-acc` classes; see
     `src/features/inventory/components/EditorFold.tsx`.
   - Every control has an accessible name: a `<Label htmlFor>` or an `aria-label`.
   - No `flex-wrap` together with `shrink-0` on the same row's children. A `<table>` sits in a
     box that scrolls (`overflow-x-auto`), never one that hides (`overflow-hidden`).
6. **Pages and the menu:**
   - A new admin page needs four things:
     - a route file `src/routes/_authenticated/admin.b.$slug.<page>.tsx`;
     - a row in `PAGE_ACCESS` (`src/lib/page-access.ts`);
     - one item in `src/config/admin-navigation.ts`, which carries the same permission;
     - a `validateSearch` that imports nothing heavy (the route's search check is in every
       page's first script).
   - `tests/page-access.test.ts` and `tests/admin-navigation-architecture.test.ts` keep these
     equal. Update the latter's expected lists.
   - The menu has **seven workspaces** (owner decision of 2026-11-29): Home, Orders, Products,
     Customers, Marketing, Money, Store.
7. **Behaviour tests, not source reading.** Extract pure rules into the feature's `lib/` and test
   them directly. Render components with the data layer mocked. Never assert on a file's text.
8. **No database migration is expected for either part.** Everything needed is already readable
   through existing queries. If you conclude one is needed, stop and say so in the PR: the owner
   applies migrations (`AGENTS.md` §8), and CI fails a PR whose migration is not applied yet.
9. **Browser check.**
   - Run the dev server and drive it with Playwright using the fake admin session in
     `tests/helpers/admin-stress.ts` (`signInWithStressData(page, "ar" | "en")`, store slug
     `test-brand`).
   - Take screenshots at 1280px and 390px, in both languages.
   - Use a throwaway spec file (for example `tests/zz-shot.spec.ts`) and delete it before
     committing.
   - Run with `PLAYWRIGHT_EXTERNAL_SERVER=1`. The first request to a fresh dev server can take
     minutes while Vite compiles, so warm it first with `curl`.
10. **Git:**
    - Branch from `main` (`claude/<name>`). One PR per part. Never push to `main`; the owner
      merges.
    - End commit messages with
      `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
    - Update `AGENTS.md` where it describes the area you change (§5 "Where do I change X"). Keep
      its style: what it is, the file, the rule, the test.

---

## Part A. "Offers & rewards": what shoppers get today

### A1. The problem

A shopper can get money off in six different ways. Each is set up on a different page and has its
own rule on what combines:

| Way                                                     | Set up on                    | Data                                                                                                                           |
| ------------------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Promo codes                                             | Discounts → Promo codes      | `promo_codes`, `promoCodesQueries.list(brandId)` (`src/lib/data/promo-codes/`)                                                 |
| Automatic offers (discount, buy X get Y, free delivery) | Discounts → Automatic offers | `store_offers`, `offersQueries.list(brandId)` (`src/lib/data/offers/`)                                                         |
| How a code meets an offer                               | Discounts                    | `business_settings.offers_combine`, `offersQueries.combine(brandId)`: `best` / `code_first` / `together`                       |
| Loyalty points, tiers, bonuses                          | Loyalty                      | `brand_loyalty_programs` + tiers, `loyaltyQueries.program(brandId)`, `loyaltyQueries.tiers(brandId)` (`src/lib/data/loyalty/`) |
| Gift cards sold online                                  | Gift cards → Settings        | `gift_card_settings`, `giftCardOnlineQueries.settings(brandId)` (`src/lib/data/gift-cards/online.ts`)                          |
| Thank-you for a review (a code or points)               | Reviews                      | `business_settings.review_reward_promo_id` / `review_reward_points`, `businessSettingsQueries.detail(brandId)`                 |
| Booking offers (services stores only)                   | Bookings → Set up → Offers   | `booking_discount_rules`, `bookingDiscountsQueries.list(brandId)` (`src/lib/data/booking-discounts/`)                          |

An owner who asks "what does a customer get from me right now, and does it add up?" has to open
five pages. The overview answers it on one.

### A2. Where it lives

- **New admin page `offers`**, labelled **"Offers & rewards"** / **«العروض والمكافآت»**. It is the
  **first item of the Marketing workspace**, before Discounts.
- Route: `src/routes/_authenticated/admin.b.$slug.offers.tsx`. It only mounts
  `OffersOverviewPage`.
- `PAGE_ACCESS`: `offers: { permission: "manage_settings" }`, the same as Discounts and Loyalty.
- Nav item in `src/config/admin-navigation.ts`, `workspace: "marketing"`, icon `Sparkles` or
  `Gift` from lucide, with a description in both languages ("Everything a shopper gets today,
  and how it combines").
- **Catalog mode** (`storefront_mode === "catalog"`): `getAdminNavItems` already suppresses
  Discounts, Loyalty and Gift cards there. Suppress `offers` the same way, and add it to the test
  "suppresses abandoned carts, loyalty and discounts in catalog mode".
- Update `tests/admin-navigation-architecture.test.ts`: the expected `marketing` list becomes
  `["offers", "discounts", "campaigns", "content-studio"]`. The dock tests may move as well.

### A3. What the page shows

Use `AdminPageHeader`:

- title "Offers & rewards";
- description "Everything a shopper gets from your store today, and how it adds up.";
- no action buttons.

Then one card per section below, in this order. **Each section is left out when it holds nothing
and the store does not use that feature at all**, except where the rule says to show an
invitation. Every section ends with a link to its own page (`Link` with `to` and
`params={{ slug }}`).

1. **"Live now": automatic offers.**
   - From `offersQueries.list(brandId)`, keep offers that are active, have started, and have not
     ended. Read the active flag from the row type (`StoreOffer` in `src/lib/offers.ts`, plus
     the list row); look for `is_active` / `starts_at` in `src/lib/data/offers/index.ts`.
   - One line each, in the store's own words when it wrote them: `offerWording(offer, lang,
money)`. Add when it ends: `offerEnds(offer, lang)`.
   - Mark a free-delivery offer for chosen areas with `areasText(offer.regions, lang)`.
   - Empty: "No automatic offer is running." plus a link "Create an offer" to the Discounts page
     (`/admin/b/$slug/discounts`; the offers tab is chosen by `DiscountsKindSwitcher`, so check
     whether it reads a search param before linking to a tab).
2. **"Codes shoppers can type": promo codes.**
   - From `promoCodesQueries.list(brandId)`, a code is **usable now** when `is_active`,
     `start_date` is null or ≤ now, and `end_date` is null or > now.
   - Show each usable code: the code, what it takes off (`discount_type` `percentage` → "20%";
     fixed → `formatMoney`), the minimum (`minimum_order_amount`), the end date, and "new
     customers only" / "returning customers only" when set.
   - **One-use codes** (`max_redemptions === 1`, made by abandoned-cart recovery or review
     rewards) are not advertised codes. Count them in one line ("+ 6 personal codes for one
     customer each") instead of listing them.
   - Expired or inactive codes are not shown; say how many in one muted line with a link.
3. **"When a code meets an offer".** One sentence from `offersQueries.combine(brandId)`:
   - `best`: "The shopper gets whichever saves more, the code or the offers; free delivery
     always applies too."
   - `code_first`: "A code the shopper types replaces the automatic offers; free delivery
     always applies too."
   - `together`: "A code and the offers both apply; free delivery always applies too."
   - Check the exact semantics against `AGENTS.md` ("A store's automatic offers") and the code
     that saves it (`saveOffersCombine`). Do not invent behaviour; quote the rule the database
     applies.
4. **"Loyalty".**
   - `loyaltyProgramState(program)` from `src/lib/loyalty-program.ts` gives `not_set_up` / `off`
     / `on`. Never read a missing row as on.
   - **On:**
     - points earned per currency unit (`points_per_currency_unit`);
     - what points are worth (`redemption_rate`; read how the loyalty page words it and reuse
       that wording, ideally by extracting a shared pure helper);
     - the bonuses that are above zero (`welcome_bonus_points`, `first_order_bonus_points`,
       `review_bonus_points`, `referral_bonus_points`);
     - each tier with its discount if it has one (`discount_percent`). Also say: "A tier's
       discount is the larger of it and the code and offers, never both" (owner decision
       2026-11-27, `AGENTS.md`).
   - **Off / not set up:** one line ("Loyalty is off") plus a link to set it up.
5. **"Gift cards".**
   - From `giftCardOnlineQueries.settings(brandId)`: whether cards are sold on the store, the
     range (`min_amount`–`max_amount`), and whether the store prints them (`print_enabled`,
     `print_fee`).
   - Say once: "A gift card is a payment, not a discount: the order keeps its full price." This
     is the owner's rule (`AGENTS.md`, Gift cards).
   - Gift cards is `manage_orders`, not `manage_settings`. If the person lacks it, leave the
     section out (check with `useProfile().hasPermission`).
6. **"Thank-you for a review".**
   - From `businessSettingsQueries.detail(brandId)`: `review_reward_points` > 0 → "N loyalty
     points" (`pointsOffer` in `src/lib/review-reward.ts`).
   - Else `review_reward_promo_id` → find that code in the promo list and word it with
     `rewardOffer`, and only while `reviewRewardUsable(promo, now)` holds.
   - Else "No thank-you is set", with a link to Reviews.
7. **"Booking offers"** (only when the store's `bookings` module is on):
   - from `bookingDiscountsQueries.list(brandId)`, active rules worded with `offerLine` from
     `src/lib/bookings/discounts.ts`;
   - add one line: "A booking gets the better of the store's offer and its booking offer"
     (`AGENTS.md`, offers on bookings).

At the bottom, a short muted **"How it adds up"** list, the store-wide rules a shopper meets at
checkout. Each is stated in `AGENTS.md`; copy the meaning, not the wording:

- each piece takes the best percentage offer that reaches it;
- a code and the offers meet as in section 3;
- free delivery always applies alongside;
- loyalty points are a discount before VAT;
- a gift card pays, it is not a discount.

### A4. Code layout

```
src/features/offers-overview/
  lib/overview.ts            pure: the sections and their lines (no React, no data calls)
  components/OffersOverviewPage.tsx
  components/OverviewSection.tsx   one card: title, state pill (on/off), lines, empty text, link
src/routes/_authenticated/admin.b.$slug.offers.tsx
tests/offers-overview.test.tsx
```

`lib/overview.ts` exports small pure functions, each with a doc comment saying what it decides:

- `liveOffers(offers, now)`
- `usableCodes(codes, now)` returns `{ advertised, personal, expired }`
- `combineSentence(combine, lang)`
- `loyaltyLines(program, tiers, lang, money)`
- `giftCardLines(settings, lang, money)`
- `reviewRewardLine(settings, promos, lang, money, now)`

Each returns plain strings or `{ text, tone? }`.

The page calls the queries (each `enabled` only when its section applies), passes the data into
these functions, and draws the cards. The page reads; it never writes. Editing stays on each
feature's own page.

### A5. Tests (`tests/offers-overview.test.tsx`)

- **Pure:**
  - a code that has not started, has ended or is inactive is not usable;
  - a one-use code is counted as personal, not listed;
  - each `offers_combine` value gives its sentence in both languages;
  - loyalty `not_set_up` / `off` / `on`, and a tier discount is worded;
  - the review reward prefers points, and a code reward is shown only while usable;
  - money uses the store's currency (`formatMoney` output, normalised for the non-breaking
    space).
- **Render:**
  - with the data modules mocked, the page draws the sections in order;
  - it leaves out Booking offers without the bookings module;
  - it leaves out Gift cards for a person without `manage_orders`;
  - each card links to its page.
- **Navigation:** update `tests/admin-navigation-architecture.test.ts` and
  `tests/page-access.test.ts` (via the table) as described in A2.

### A6. Acceptance criteria

- An owner sees, on one page, every way a shopper gets money off today, in both languages, with
  the store's currency, and nothing that has ended.
- The page makes no write, needs no migration, and adds no `as any`.
- It is hidden in catalog mode and from staff without `manage_settings`.
- Screenshots at 1280px and 390px, in Arabic and English, are attached to the PR.

---

## Part B. A home page per staff role

### B1. The problem

- Every member of staff lands on the dashboard (`src/routes/_authenticated/admin.index.tsx` →
  `shortcutTarget` in `src/lib/app-shortcuts.ts` → `/admin/b/<slug>/dashboard`).
- The admin guard's `homePageOf` (`src/lib/page-access.ts`) sends only couriers elsewhere, to
  `orders`.
- The dashboard (`src/routes/_authenticated/admin.b.$slug.dashboard.tsx`) is built for the owner:
  today's strip, the attention list, the store's status, KPI cards, the daily chart, stock alerts,
  visits, the launch checklist.
- A member of staff without `view_financials` already gets a reduced version (no money figures,
  `salesCountsSince` instead). But they still read a page of sales counts and KPI cards that are
  not their job, and on a phone their work (the attention list) sits below the fold.

Staff presets (`PERMISSION_PRESETS`, `src/features/team/lib/team-shared.ts`):

| Preset            | Permissions                         |
| ----------------- | ----------------------------------- |
| Full operational  | all five                            |
| Sales & orders    | `manage_orders`, `manage_customers` |
| Inventory & stock | `manage_inventory`, `manage_orders` |
| Finance           | `view_financials`, `manage_orders`  |

Admins (`admin`, `brand_admin`, `super_admin` roles) have everything. Couriers already have their
own screen. A cashier role is **out of scope**: it waits on the owner's POS decision.

### B2. The decision

**Keep one home address (`/admin/b/<slug>/dashboard`) and make its content follow the person.**
Do not redirect staff to other pages. This keeps:

- the phone's dock "Home" tab;
- the app shortcuts (`/admin?go=…`);
- bookmarks;
- `homePageOf`;
- the page guard.

The dashboard decides its **mode** from the person's role and permissions with one pure function:

```ts
// src/features/dashboard/lib/home-mode.ts
export type HomeMode = "owner" | "work";
export function homeMode(caller: {
  role?: string | null;
  permissions?: readonly string[];
}): HomeMode;
```

- `owner`: admin roles, or anyone holding `view_financials`. Finance staff need the figures. The
  page is today's dashboard, unchanged.
- `work`: everyone else (sales, orders, stock, mixed). The page becomes **"Today's work"**,
  described in B3.

Everything else on the dashboard stays for the owner. **Do not change the owner's dashboard in
this PR.**

### B3. What "Today's work" shows

Heading via `AdminPageHeader`:

- title **"Today's work"** / «عمل اليوم»;
- description "What needs you now";
- no period switch (the owner's 7/30/90-day switch is for figures).

Sections, in this order. Each is drawn only when the person has the permission it needs, and **a
section with nothing in it is left out**. When nothing at all needs them, one calm line: "Nothing
needs you right now." plus links to their usual pages.

1. **The attention list, first and full width.**
   - Reuse `AttentionList` and `attentionLines` (`src/features/dashboard/lib/dashboard-today.ts`):
     appointments, orders to prepare, returns to inspect, low stock.
   - Filter its kinds by permission:
     - `prepare` and `appointments` need `manage_orders`;
     - `returns` needs `manage_orders` (check `PAGE_ACCESS.returns`);
     - `low_stock` needs `manage_inventory`.
   - **This is what makes the phone's first screen their work.**
2. **Orders waiting on the team** (`manage_orders`).
   - The orders that have waited two days or more, the oldest first, as the list's own rows or
     the orders board's cards. Use `orderWaiting` / `OrderWaitingBadge`, which read
     `orders.stage_changed_at`.
   - Up to 5, with "All orders" linking to `/admin/b/$slug/orders`.
3. **Transfers to check** (`manage_orders`): orders with a BenefitPay receipt waiting for approval.
   The orders list has this filter ("Awaiting payment"); link to it rather than approving from the
   home page. **Approving stays on the order** (it asks first, `transferApprovalAsk`).
4. **Pieces to make** (`manage_orders`, store has the `made_to_order` module): the count from
   `piecesToMake` (`src/features/supplier-orders/lib/pieces-to-make.ts`), linking to Supplier
   orders → "Pieces to make".
   - That page is `view_financials`-only since 2026-11-29 (Money workspace); check `PAGE_ACCESS`
     for `supplier-orders`.
   - If order staff cannot open it, show the count without a link, or link to the orders filtered
     to the workshop stage instead. Decide from `PAGE_ACCESS`; never show a link the guard would
     refuse.
5. **Stock** (`manage_inventory`):
   - reuse `StockAlertsCard` (sizes running out);
   - add one line for products needing attention, from `productAttentionReasons`
     (`src/features/inventory/lib/attention.ts`) counts, linking to the inventory's
     "Needs attention" tab;
   - add one line for a stock count in progress (`src/lib/data/stock-counts/`), linking to it.
6. **Clients to message** (`manage_customers`): reuse `OutreachDashboardLine`.
7. **Review requests to send**: reuse `ReviewRequestQueue`. Check its own permission needs.
8. **Bookings glance**: reuse `BookingsGlanceCard`, only with the `bookings` module and
   `manage_orders`.

**Not on "Today's work":**

- money figures, KPI cards, the daily chart, the period switch, visits;
- the launch checklist and guided setup (those are for staff who may change settings);
- the store's busy pause (`StoreStatusCard`, settings permission).

### B4. Reads, and not reading finance data

`useDashboardData` (`src/features/dashboard/hooks/use-dashboard-data.ts`) already gates the
finance reads with `canViewFinancials`.

In `work` mode, **do not call `useDashboardData` at all**. Write a lighter hook
`useStaffHomeData` that reads only what the sections above draw:

- the open orders (`ordersQueries.dashboard(brandId)` or the list's own read; check which one
  `AttentionList`'s counts come from);
- what `StockAlertsCard` already reads;
- the stock count state.

The database's row-level security refuses finance reads to these people anyway, but a refused
read is wasted time and an error in the console.

Keep the dashboard route file thin: pick the mode at the top, render `OwnerDashboard` (today's
body, moved out unchanged into `src/features/dashboard/components/OwnerDashboard.tsx` if the route
would otherwise grow) or `StaffHome` (`src/features/dashboard/components/StaffHome.tsx`). Check
`wc -l` before and after.

### B5. Phone

- The phone's dock (`DOCK_WORKSPACES`: Home, Orders, Products, Customers) is unchanged; "Home"
  opens the same address.
- In `work` mode, the attention list is the first thing under the heading. No KPI band above it.
- Check at 390px that the first screen shows at least the first two attention lines.

### B6. The owner can see what staff see

On the Team page (`src/features/team/`), each member's row gets a small line naming their home:

- "Opens on: Today's work (orders, stock)";
- or "Opens on: Dashboard".

It comes from `homeMode` and the member's permissions, so an owner understands why a member's
home looks different. Pure helper `homeModeLabel(mode, permissions, lang)` in the same `lib`
file.

Optional, only if small: a "Preview" link is **out of scope**. Do not build impersonation.

### B7. Code layout

```
src/features/dashboard/lib/home-mode.ts          pure: homeMode, workSections(permissions, modules), homeModeLabel
src/features/dashboard/hooks/use-staff-home-data.ts
src/features/dashboard/components/StaffHome.tsx
(src/features/dashboard/components/OwnerDashboard.tsx, only if needed to keep the route from growing)
src/routes/_authenticated/admin.b.$slug.dashboard.tsx   picks the mode
tests/staff-home.test.tsx
```

`workSections(permissions, modules)` returns the ordered list of section ids the person gets, so
the rule is tested without rendering:

- Sales & orders: `["attention", "waiting", "transfers", "clients", "reviews"]`;
- Inventory & stock: `["attention", "waiting", "transfers", "stock"]` (it also has
  `manage_orders`).

### B8. Tests (`tests/staff-home.test.tsx`)

- **`homeMode`:**
  - an admin → `owner`;
  - each preset → finance `owner`, sales `work`, inventory `work`;
  - a member with only `manage_customers` → `work`;
  - an inactive member is never `owner`.
- **`workSections`:** per preset, the exact ordered list. A store without the `bookings` or
  `made_to_order` module gets no bookings or pieces-to-make section.
- **Attention filter:** a person without `manage_inventory` never gets `low_stock`; without
  `manage_orders`, never `prepare`.
- **Render:**
  - with the data mocked, `StaffHome` for a sales member draws "Today's work", the attention list
    first, and no money figure (assert no `formatMoney` output of the sales total, and no KPI
    card);
  - with nothing waiting, it draws the calm line.
- **The owner's dashboard is unchanged:** the existing dashboard tests
  (`tests/dashboard-*.test.tsx`, `tests/admin-dashboard-order-phone.test.tsx`,
  `tests/service-dashboard.test.tsx`) still pass without edits beyond imports.

### B9. Acceptance criteria

- A "Sales & orders" or "Inventory & stock" member opens the admin and sees their own work first,
  on a laptop and on a phone, in both languages. They see no money figure and trigger no finance
  read.
- Owners, admins and finance staff see the dashboard exactly as today.
- No address, permission, guard or menu changes. No migration.
- Screenshots in the PR:
  - a sales member and a stock member, at 390px and 1280px, Arabic and English;
  - the owner's dashboard, to show it is unchanged.
  - Make the fake session's profile carry the preset's permissions: see how
    `tests/helpers/admin-stress.ts` builds `user` / the profile row, and add a parameter rather
    than a copy of the helper.

---

## 1. Hand-off checklist for the PRs

For each part's PR description:

- what changed, as a short table or list;
- why, citing the ease-of-use review of 2026-11-28;
- what did not change;
- the checks you ran, with honest results. Say what you did not check;
- the screenshots;
- "No migration".

Update `AGENTS.md` §5 with one entry per part (what, where, the rule, the test), and
`docs/README.md` if it indexes plans.

## 2. Things not to do

- Do not change how any discount, offer, points or gift card is calculated. Both parts only
  **read and explain**.
- Do not move pages between workspaces again (owner decision of 2026-11-29).
- Do not add a cashier role or anything for the POS (waiting on the owner).
- Do not redirect staff away from `/dashboard`; Part B changes the content of the home page, not
  its address.
- Do not write a figure the Reports do not already compute.

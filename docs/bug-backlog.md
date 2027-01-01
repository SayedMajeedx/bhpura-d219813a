# Bug Backlog

Real bugs found during the maintainability refactors (Phases 4–5). Refactors must preserve behaviour, so these were **recorded, not fixed**. Fix each in its own small PR with a test that fails before the fix.

When you fix one, delete its entry (the PR is the record). When a refactor finds a new one, add it here instead of fixing it in the refactor PR.

Line numbers are as of 2026-09-24 and may drift; search for the quoted code.

---

Every bug found up to #53 is fixed; #54 is open below (#53: `public/fonts/english-font.woff2`, served as "Cormorant Garamond", was a Canela trial cut; it is now the open Cormorant Garamond, OFL, with its licence in `public/fonts/licenses/`).

## #54 A booking whose card payment failed loses its day

Found 2027-01-01 (review of the December releases). A card payment that fails cancels its order (`trg_terminal_payment_status_proc`), and the booking follows (`sync_bookings_with_order` sets it `cancelled`), while the cart still carries that booking. Paying again places the order afresh, which the database refuses for a cancelled booking, so the shopper has to choose the day again, with the booking error as the only explanation. Latent: no store takes cards today. Fix by holding the day again (`hold_booking`) before the retry, or by telling the shopper to choose their day again with a link to the booking page.

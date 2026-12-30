# Working on mada-coaching.com

- Pages are generated: edit `_src/`, run `python3 _src/build.py`, commit both. Bump `VERSION` in `_src/config.py` when CSS or JS changes.
- `main` is the live site, about a minute after a merge. There is no staging. `main` is protected: every change is a pull request, and the
  "check" run must pass first, for the owner too. Who can say yes to a merge
  (agreed 30 Dec 2026): Nicolas merges Academy content, wording and bug fixes himself once the check is green. Anything that touches
  payments, prices, access rights or customer emails still waits for Hani's yes. So does everything else, until they agree the rest.

## Payments come first
Any change near pricing, checkout, sign-in or My Mada follows `docs/payment-release-checklist.md`.

1. **Prove the outcome, not a step towards it.** "The button opens the checkout page" is not proof. "Pressing the button on that page opens
   Stripe with the right name and price" is. `node tests/checkout.test.js` asks exactly that; a new way to pay needs a new check there.
2. **Read every removed line** in a rewrite of a file on that path (`git diff main -- assets/js/call.js | grep '^-'`) and say where its job went.
   A page that lost something throws no error.
3. **"Not tested" on a payment step means not ready.** Stop and tell Hani in the first line of the reply, never in a list at the end.
4. **Look at the live page after release.** If this session cannot open the site, use Hani's Chrome or the "Watch the live checkout" run. If
   neither is possible, say the release is unverified and do not call it done.
5. **A page must never fail silently.** Anything drawn into an `-app` element shows a message and a way on when something is missing, and
   calls `MadaSafety.problem(stage)` so the team hears about it.
6. **When the offer changes, everything that describes it changes with it:** pages, FAQ, terms, refunds, structured data, and the emails in
   mada-ai (`_shared/welcome/template.ts`, `_shared/mail/config.ts`, `_shared/mail/funnels/`).
7. **Every new thing on sale is checked against every active discount code,** above all the 100% ones, and against the total the customer
   really pays, booking tools' own fees included.

# Before and after any change that can touch payments

It can touch payments if it changes `call.js`, `my-mada.js`, `upgrade-modal.js`, `ai-session.js`, `safety.js`, `pricing.py`, a pricing or
checkout section, or, in mada-ai, `prep-access`, `stripe-webhook`, `prep.ts` or a migration on `prep_passes` or `interview_credits`.

**Why this exists.** A page can build, match the price list and pass every other test and still not take a payment. Only pressing the
buttons shows it.

## Before merging
1. `python3 _src/build.py`, then `node tests/checkout.test.js`: all pass. A new plan, add-on or buy button gets its own check there.
2. The pull request's "Check the site" run is green. Do not merge while it is red or still running.
3. A price change: `_src/pricing.py`, `tests/pricing_contract.json` and mada-ai's `prep.ts` changed together. Backend merges first.
4. "Not tested" on a payment step means not ready to merge.

## After merging (5 minutes, nothing is bought)
5. "Watch the live checkout" is green for the new commit.
6. Signed in, press each buy button on /pricing/. Stripe opens with the right name and price. Press Back: "You have not been charged".
7. A backend change: the "Deploy to Supabase" run is green, including "payment functions are live, locked and configured".
8. A webhook, secret or grant change: one real or test-mode purchase and refund, with the owner's approval, before calling it done.

## If it breaks
Revert the merge first (GitHub: Revert, merge; live in about a minute), then find out why.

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
5. A rewrite of a payment script: read every removed line and say where its job went.
6. Anything new on sale: try each active discount code on it, above all the 100% ones. A code meant for Mada AI must not reach anything
   with a human coach. In Stripe that means the coupon lists the Mada AI products (`STRIPE_PRODUCTS` in mada-ai's `prep.ts`), and a new
   Mada AI item is added to both.
7. The offer changed: update the emails in mada-ai, the FAQ, terms and refunds in the same piece of work.

## After merging (5 minutes, nothing is bought)
8. "Watch the live checkout" is green for the new commit.
9. Signed in, press each buy button on /pricing/. Stripe opens with the right name and price. Press Back: "You have not been charged".
10. A backend change: the "Deploy to Supabase" run is green, including "payment functions are live, locked and configured".
11. A webhook is not done until Stripe shows a real delivery answered 200. Then, for a webhook, secret or grant change: one real or test-mode purchase and refund, with the owner's approval, before calling it done.

## Keeping the watch alive
GitHub switches off scheduled runs in a public repository after 60 days without a commit. After a quiet spell, open Actions, "Watch the live
checkout", and switch it back on if GitHub paused it.

## If it breaks
Revert the merge first (GitHub: Revert, wait for "check", merge; live about seven minutes later), then find out why.

# Working on mada-coaching.com

- Pages are generated: edit `_src/`, run `python3 _src/build.py`, commit both. Bump `VERSION` in `_src/config.py` when CSS or JS changes.
- A push to `main` is live in about a minute. There is no staging.
- **Payments come first.** Any change near pricing, checkout, sign-in or My Mada follows `docs/payment-release-checklist.md`, and
  `node tests/checkout.test.js` must pass before merging. A new way to pay needs a new check in that file.
- Never report a payment change as done while a payment step is "not tested".

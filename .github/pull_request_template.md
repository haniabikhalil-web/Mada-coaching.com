**What changes for a visitor**


**Does it touch pricing, checkout, sign-in, My Mada or a discount code?** Yes / No

If yes:
- [ ] `node tests/checkout.test.js` passes, and anything new on sale has its own check in it
- [ ] Every removed line in the payment scripts was read, and its job still happens somewhere
- [ ] Active discount codes were checked against anything new on sale
- [ ] Emails, FAQ, terms and refund wording still match the offer
- [ ] Nothing on the payment path is "not tested" (if something is, this is not ready)

After merging: "Watch the live checkout" is green, and each buy button was pressed on the live site.

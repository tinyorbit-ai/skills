feat(giftcards): record gift cards spent at partner tills

Retail partners now sell against our gift cards in store. Their webhook tells us when
a card was spent so it can't be spent again online.

## What

- `handlePartnerRedemption` records the partner's redemption with a partner-scoped
  order id.
- A test for the recorded row.

Rollout: ungated — partner webhook only — no storefront or checkout change.

perf(giftcards): let the redeemed check use the primary key

Checkout's gift card step got slow as redemptions grew. `isRedeemed` wraps the
column in `trim()`, so Postgres can't use the `gift_card_redemptions` primary key and
scans the whole table on every redeem.

## What

- Compare `code` directly, so the lookup uses the primary key.
- The same codes match as before.

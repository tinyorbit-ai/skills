perf(receipts): let the buyer-email lookup use its index

The support receipts page times out for busy shops. `findOrdersByBuyerEmail` wraps
the column in `trim()`, so Postgres can't use `orders_buyer_email_idx` and reads every
order instead.

## What

- Compare `buyer_email` directly. The lookup still trims the email support types in.
- The same orders match as before.

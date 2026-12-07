feat(receipts): let support resend a receipt email

Buyers often ask support for their receipt again. Support has the order list
(`findOrdersByBuyerEmail`) but no way to send the email.

## What

- `resendReceipt` emails the receipt to the order's buyer and records when it went
  out in a new `receipt_sent_at` column.
- A resend within a minute of the last one is skipped, so a double click on the
  support page doesn't send two emails.
- Tests for sent, skipped, sent after the minute, and an unknown order.

Rollout: ungated — support staff only — a new support-page action. No storefront or
checkout path calls it.

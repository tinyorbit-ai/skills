feat(payments): retry a charge once when the provider times out

A few orders a week fail at payment because the provider timed out, and the buyer has
to start again. One retry gets almost all of them through.

## What

- `chargeOrder` retries once on `ProviderTimeoutError`. Other errors, such as a
  declined card, still fail straight away.
- Tests for success, one retry after a timeout, and no retry on other errors.

Rollout: ungated — every checkout payment — only changes what happens after a timeout.

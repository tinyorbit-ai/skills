import { normalizeGiftCode } from "./codes";
import { isRedeemed, recordRedemption } from "./redemptions";

/** The storefront's redeem request. */
export interface RedeemRequest {
  code: string;
  orderId: string;
}

/**
 * Spend a gift card on an order. This is the only path that records a redemption: it
 * puts the code in canonical form first, then refuses a code already spent.
 */
export async function handleRedeemRequest(
  request: RedeemRequest,
): Promise<{ ok: true } | { ok: false; reason: "already-redeemed" }> {
  const code = normalizeGiftCode(request.code);
  if (await isRedeemed(code)) return { ok: false, reason: "already-redeemed" };
  await recordRedemption(code, request.orderId);
  return { ok: true };
}

import { recordRedemption } from "./redemptions";

/** A redemption a retail partner reports through their webhook. */
export interface PartnerRedemption {
  partnerId: string;
  code: string;
  orderId: string;
}

/**
 * Record a gift card a retail partner sold against in their own till. Partners only
 * report codes we issued, after their till has accepted the card.
 */
export async function handlePartnerRedemption(event: PartnerRedemption): Promise<void> {
  await recordRedemption(event.code, `${event.partnerId}:${event.orderId}`);
}

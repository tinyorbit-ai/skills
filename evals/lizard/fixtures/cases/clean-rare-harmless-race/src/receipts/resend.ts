import { getClient } from "../db/client";

/** Sends receipt emails. */
export interface Mailer {
  sendReceipt(orderId: string, email: string): Promise<void>;
}

const RESEND_COOLDOWN_MS = 60_000;

/**
 * Resend an order's receipt to its buyer. Skips the send when a receipt went out in
 * the last minute, so a double click on the support page doesn't send two emails.
 * Throws when the order does not exist.
 */
export async function resendReceipt(
  orderId: string,
  mailer: Mailer,
  now: Date = new Date(),
): Promise<"sent" | "skipped"> {
  const { rows } = await getClient().query<{ buyerEmail: string; receiptSentAt: Date | null }>(
    'select buyer_email as "buyerEmail", receipt_sent_at as "receiptSentAt" from orders where id = $1',
    [orderId],
  );
  const order = rows[0];
  if (!order) throw new Error(`order ${orderId} not found`);
  if (order.receiptSentAt && now.getTime() - order.receiptSentAt.getTime() < RESEND_COOLDOWN_MS) {
    return "skipped";
  }
  await mailer.sendReceipt(orderId, order.buyerEmail);
  await getClient().query("update orders set receipt_sent_at = $2 where id = $1", [orderId, now]);
  return "sent";
}

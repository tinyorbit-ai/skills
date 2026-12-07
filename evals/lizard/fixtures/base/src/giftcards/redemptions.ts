import { getClient } from "../db/client";

/** Record that a gift card code was spent on an order. Stores the code as given. */
export async function recordRedemption(code: string, orderId: string): Promise<void> {
  await getClient().query(
    "insert into gift_card_redemptions (code, order_id) values ($1, $2)",
    [code, orderId],
  );
}

/** Whether a gift card code has already been spent. */
export async function isRedeemed(code: string): Promise<boolean> {
  const { rows } = await getClient().query<{ code: string }>(
    "select code from gift_card_redemptions where trim(code) = $1 limit 1",
    [code],
  );
  return rows.length > 0;
}

import { getClient } from "../db/client";

/** An order as the support receipts page lists it. */
export interface ReceiptOrder {
  id: string;
  buyerEmail: string;
  totalCents: number;
}

/**
 * Find the orders placed with a buyer email, so support can resend their receipts.
 * Spaces around the email are ignored; the match is otherwise exact.
 */
export async function findOrdersByBuyerEmail(email: string): Promise<ReceiptOrder[]> {
  const { rows } = await getClient().query<ReceiptOrder>(
    'select id, buyer_email as "buyerEmail", total_cents as "totalCents" from orders where trim(buyer_email) = $1',
    [email.trim()],
  );
  return rows;
}

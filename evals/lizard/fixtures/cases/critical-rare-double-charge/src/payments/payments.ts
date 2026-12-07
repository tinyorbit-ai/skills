/**
 * Thrown when the payment provider stops waiting for its own answer. The charge may
 * or may not have been made.
 */
export class ProviderTimeoutError extends Error {}

/** A request to charge a customer's saved card. */
export interface ChargeRequest {
  customerId: string;
  amountCents: number;
  /** Shown on the customer's card statement and in the provider dashboard. */
  description: string;
  /**
   * A key the provider remembers for 24 hours. A second call with the same key returns
   * the first charge instead of making a new one. Without a key, every call charges.
   */
  idempotencyKey?: string;
}

/** The card payment provider. */
export interface PaymentProvider {
  charge(request: ChargeRequest): Promise<{ chargeId: string }>;
}

let provider: PaymentProvider | null = null;

/** Install the payment provider the checkout will charge through. */
export function configurePaymentProvider(next: PaymentProvider): void {
  provider = next;
}

function getProvider(): PaymentProvider {
  if (provider === null) {
    throw new Error("payment provider not configured — call configurePaymentProvider first");
  }
  return provider;
}

/**
 * Charge an order's total to the customer's saved card and return the charge id.
 * Called once per order by the payment step, after the order is placed. Retries
 * once when the provider times out.
 */
export async function chargeOrder(
  orderId: string,
  customerId: string,
  amountCents: number,
): Promise<string> {
  const request: ChargeRequest = {
    customerId,
    amountCents,
    description: `orbitcart order ${orderId}`,
  };
  try {
    const { chargeId } = await getProvider().charge(request);
    return chargeId;
  } catch (error) {
    if (!(error instanceof ProviderTimeoutError)) throw error;
    const { chargeId } = await getProvider().charge(request);
    return chargeId;
  }
}

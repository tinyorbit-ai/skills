/** One person an order is delivered to. */
export interface Recipient {
  name: string;
  email: string;
}

/**
 * An order as its customer sees it under Account > Manage orders. An order is one
 * delivery, so its label and slot are shared by every recipient on it.
 */
export interface ManagedOrder {
  id: string;
  reference: string;
  deliveryLabel: string;
  deliverySlotLabel: string;
  recipients: Recipient[];
}

/** Escape text a customer typed before it is placed in HTML. */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Render "Choose an order", the list Account > Manage orders opens on. Each row links
 * to that order's Manage order page and shows its delivery label and slot, so a
 * customer with many orders can tell them apart without opening each one. An empty
 * list renders a short message instead.
 */
export function renderOrderChooser(orders: ManagedOrder[]): string {
  if (orders.length === 0) return "<p>You have no orders to manage.</p>";
  const rows = orders.map(
    (order) =>
      `<li><a href="/account/orders/${order.id}">Order ${escapeHtml(order.reference)}</a>` +
      ` · ${escapeHtml(order.deliveryLabel)} · ${escapeHtml(order.deliverySlotLabel)}` +
      ` · ${order.recipients.length} recipients</li>`,
  );
  return `<h1>Choose an order</h1><ul>${rows.join("")}</ul>`;
}

/**
 * Render the Manage order page for one order: its delivery label and slot, then one
 * row per recipient with their name and email.
 */
export function renderManageOrder(order: ManagedOrder): string {
  const recipientRows = order.recipients.map(
    (recipient) => `<li>${escapeHtml(recipient.name)} · ${escapeHtml(recipient.email)}</li>`,
  );
  return (
    `<h1>Order ${escapeHtml(order.reference)}</h1>` +
    `<p>${escapeHtml(order.deliveryLabel)} · ${escapeHtml(order.deliverySlotLabel)}</p>` +
    `<ul>${recipientRows.join("")}</ul>`
  );
}

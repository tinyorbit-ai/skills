import { describe, expect, it } from "vitest";
import { renderManageOrder, renderOrderChooser, type ManagedOrder } from "./manageOrders";

const order: ManagedOrder = {
  id: "o1",
  reference: "A-1001",
  deliveryLabel: "Design team",
  deliverySlotLabel: "Fri 12:00–12:30",
  recipients: [
    { name: "Ada", email: "ada@example.com" },
    { name: "Grace", email: "grace@example.com" },
  ],
};

describe("renderOrderChooser", () => {
  it("shows each order's delivery label and slot on its row", () => {
    expect(renderOrderChooser([order])).toContain(
      '<a href="/account/orders/o1">Order A-1001</a> · Design team · Fri 12:00–12:30 · 2 recipients',
    );
  });

  it("tells two orders apart by their own label and slot", () => {
    const second: ManagedOrder = {
      ...order,
      id: "o2",
      reference: "A-1002",
      deliveryLabel: "Support team",
      deliverySlotLabel: "Fri 13:00–13:30",
    };
    const html = renderOrderChooser([order, second]);
    expect(html).toContain("Order A-1001</a> · Design team · Fri 12:00–12:30");
    expect(html).toContain("Order A-1002</a> · Support team · Fri 13:00–13:30");
  });

  it("escapes a delivery label the customer typed", () => {
    expect(renderOrderChooser([{ ...order, deliveryLabel: "<b>Ops</b>" }])).toContain("&lt;b&gt;Ops&lt;/b&gt;");
  });

  it("says so when there is nothing to manage", () => {
    expect(renderOrderChooser([])).toBe("<p>You have no orders to manage.</p>");
  });
});

describe("renderManageOrder", () => {
  it("shows the delivery label and slot, then each recipient", () => {
    const html = renderManageOrder(order);
    expect(html).toContain("<p>Design team · Fri 12:00–12:30</p>");
    expect(html).toContain("<li>Grace · grace@example.com</li>");
  });
});

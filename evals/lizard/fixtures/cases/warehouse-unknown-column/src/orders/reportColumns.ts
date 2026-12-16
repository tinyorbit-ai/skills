const fields = { order: "order_id", region: "region_id" };

export const reportColumns = {
  orders: [fields.order],
  returns: [fields.order],
  shipments: [fields.order, fields.region],
};

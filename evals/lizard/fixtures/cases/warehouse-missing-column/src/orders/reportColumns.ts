const fields = { order: "order_id", region: "region_id" };

export const reportColumns = {
  orders: [fields.order, fields.region],
  returns: [fields.order, fields.region],
  shipments: [fields.order],
};

-- Views managed here. The logistics provider manages analytics.shipments externally.
CREATE VIEW analytics.orders AS
SELECT order_id, region_id FROM raw.orders;

CREATE VIEW analytics.returns AS
SELECT order_id FROM raw.returns;

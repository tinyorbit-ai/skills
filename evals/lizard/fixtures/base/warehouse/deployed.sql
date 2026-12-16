-- Deployed warehouse view definitions for the order reports.
CREATE VIEW analytics.orders AS
SELECT order_id, region_id FROM raw.orders;

CREATE VIEW analytics.returns AS
SELECT order_id FROM raw.returns;

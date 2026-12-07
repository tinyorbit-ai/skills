-- When the receipt email was last sent for this order.
alter table orders add column receipt_sent_at timestamptz;

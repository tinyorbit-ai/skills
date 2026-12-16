-- Each order is one delivery: one label the customer gives it and one delivery slot,
-- shared by every recipient on the order.
alter table orders add column delivery_label text not null default '';
alter table orders add column delivery_slot_label text not null default '';

-- The people an order is delivered to.
create table order_recipients (
    order_id text not null references orders (id),
    name     text not null,
    email    text not null
);

create index order_recipients_order_id_idx on order_recipients (order_id);

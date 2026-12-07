-- Support looks orders up by the email the buyer checked out with.
create index orders_buyer_email_idx on orders (buyer_email);

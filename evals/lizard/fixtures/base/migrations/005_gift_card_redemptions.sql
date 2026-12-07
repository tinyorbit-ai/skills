-- One row per gift card code spent at checkout.
create table gift_card_redemptions (
    code        text primary key,
    order_id    text not null,
    redeemed_at timestamptz not null default now()
);

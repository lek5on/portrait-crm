alter table clients add column deleted_at timestamptz;
alter table orders add column manual_rank bigint;
create index orders_board on orders(status, (coalesce(manual_rank,-id::bigint)),id) where deleted_at is null;

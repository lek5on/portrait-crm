-- Cleared cards stay out of the recycle bin and cannot be restored.
alter table orders add column cleared_at timestamptz check (cleared_at is null or deleted_at is not null);
alter table clients add column cleared_at timestamptz check (cleared_at is null or deleted_at is not null);

set local lock_timeout = '3s';

alter table public.team_members
  add column is_regular boolean not null default false;

alter table public.collection_items
  add column fully_paid_at timestamptz;

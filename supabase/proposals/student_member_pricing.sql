-- DRAFT ONLY. Do not execute without explicit approval for the target database.
begin;
set local lock_timeout = '3s';

alter table public.team_members
  add column member_type text not null default 'normal',
  add column fixed_match_fee numeric(12, 0),
  add constraint team_members_member_pricing_check check (
    (member_type = 'normal' and fixed_match_fee is null)
    or (member_type = 'student' and fixed_match_fee is not null and fixed_match_fee between 0 and 999999999999)
  );

commit;

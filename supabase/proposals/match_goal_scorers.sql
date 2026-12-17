-- PROPOSAL ONLY. Do not execute without the user's explicit approval.
-- Target: ysosiwdwmwyqnhkgsjnh (configured in .env.local).
-- After approval, create a migration with `supabase migration new match_goal_scorers`
-- and copy this SQL into it. No historical scorer data is inferred or backfilled.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

create table public.match_goal_scorers (
  match_id uuid not null references public.matches(id) on delete cascade,
  participant_id uuid not null references public.match_participants(id) on delete cascade,
  goals integer not null check (goals > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (match_id, participant_id)
);
create index match_goal_scorers_participant_idx on public.match_goal_scorers (participant_id);

alter table public.match_goal_scorers enable row level security;
revoke all on public.match_goal_scorers from public, anon, authenticated;
grant select on public.match_goal_scorers to anon, authenticated;
grant insert, update, delete on public.match_goal_scorers to authenticated;

-- Same public-read / active-global-admin-write model as the existing business tables.
create policy public_read on public.match_goal_scorers for select to anon, authenticated using (true);
create policy admin_insert on public.match_goal_scorers for insert to authenticated with check (
  (select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'admin' and status = 'active'))
  and exists (
    select 1 from public.match_participants p join public.matches m on m.id = p.match_id
    where p.id = participant_id and p.match_id = match_goal_scorers.match_id and m.status = 'completed'
  )
);
create policy admin_update on public.match_goal_scorers for update to authenticated using (
  (select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'admin' and status = 'active'))
) with check (
  (select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'admin' and status = 'active'))
  and exists (
    select 1 from public.match_participants p join public.matches m on m.id = p.match_id
    where p.id = participant_id and p.match_id = match_goal_scorers.match_id and m.status = 'completed'
  )
);
create policy admin_delete on public.match_goal_scorers for delete to authenticated using (
  (select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'admin' and status = 'active'))
);

-- SECURITY INVOKER keeps the caller's grants and RLS in force.
-- Match row lock serializes edits for this match; only the new scorer table is written.
create function public.set_match_goal_scorers(p_team_id uuid, p_match_id uuid, p_scorers jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  v_match public.matches%rowtype;
  v_count integer;
  v_distinct integer;
  v_total numeric;
begin
  if not exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'admin' and status = 'active') then
    raise exception 'Bạn không có quyền cập nhật ghi bàn.' using errcode = '42501';
  end if;
  if p_scorers is null or jsonb_typeof(p_scorers) <> 'array' then
    raise exception 'Danh sách cầu thủ ghi bàn không hợp lệ.';
  end if;
  -- Validate JSON before casts or any write. Empty array explicitly clears the scorer list.
  if exists (
    select 1 from jsonb_array_elements(p_scorers) r
    where jsonb_typeof(r) <> 'object'
      or jsonb_typeof(r->'participantId') is distinct from 'string'
      or coalesce(r->>'participantId', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or jsonb_typeof(r->'goals') is distinct from 'number'
  ) then
    raise exception 'Cầu thủ hoặc số bàn không hợp lệ.';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_scorers) r
    where (r->>'goals')::numeric < 1 or (r->>'goals')::numeric > 2147483647
      or trunc((r->>'goals')::numeric) <> (r->>'goals')::numeric
  ) then
    raise exception 'Số bàn phải là số nguyên từ 1 trở lên.';
  end if;
  select count(*), count(distinct (r->>'participantId')::uuid), coalesce(sum((r->>'goals')::numeric), 0)
    into v_count, v_distinct, v_total from jsonb_array_elements(p_scorers) r;
  if v_count <> v_distinct then raise exception 'Mỗi cầu thủ chỉ được chọn một lần.'; end if;

  select * into v_match from public.matches where id = p_match_id and team_id = p_team_id for no key update;
  if not found then raise exception 'Không tìm thấy trận đấu của đội này.'; end if;
  if v_match.status <> 'completed' then raise exception 'Chỉ cập nhật ghi bàn cho trận đã đá.'; end if;
  if v_total > v_match.home_score then raise exception 'Tổng số bàn của cầu thủ vượt tỉ số đội mình.'; end if;

  -- Attendance changes cannot delete saved goals. Previously saved scorers remain editable.
  if exists (
    select 1 from jsonb_array_elements(p_scorers) r
    where not exists (
      select 1 from public.match_participants p
      where p.id = (r->>'participantId')::uuid and p.match_id = p_match_id
        and (p.response = 'going' or exists (
          select 1 from public.match_goal_scorers s where s.match_id = p_match_id and s.participant_id = p.id
        ))
    )
  ) then raise exception 'Cầu thủ không thuộc danh sách tham gia trận này.'; end if;

  delete from public.match_goal_scorers s where s.match_id = p_match_id
    and not exists (select 1 from jsonb_array_elements(p_scorers) r where (r->>'participantId')::uuid = s.participant_id);
  insert into public.match_goal_scorers (match_id, participant_id, goals)
    select p_match_id, (r->>'participantId')::uuid, ((r->>'goals')::numeric)::integer from jsonb_array_elements(p_scorers) r
    on conflict (match_id, participant_id) do update set goals = excluded.goals, updated_at = now();
end;
$$;
revoke all on function public.set_match_goal_scorers(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.set_match_goal_scorers(uuid, uuid, jsonb) to authenticated;
commit;

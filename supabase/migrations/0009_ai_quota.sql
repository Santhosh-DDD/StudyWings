-- StudyWings — 0009 AI daily quota
-- Per-user daily counter for AI practice generations, enforced server-side by
-- the generate-questions Edge Function (service role). The limit comes from
-- platform_settings.ai_daily_limit. Days are counted in UTC.
--
-- consume_ai_quota is a single atomic upsert that only increments while the
-- count is below the limit, so concurrent requests cannot exceed it.

create table public.ai_daily_usage (
  user_id     uuid not null references public.profiles (id) on delete cascade,
  usage_date  date not null,
  count       integer not null default 0 check (count >= 0),
  updated_at  timestamptz not null default now(),
  primary key (user_id, usage_date)
);

alter table public.ai_daily_usage enable row level security;
-- No API access: only the Edge Function (service role) and the functions below.
revoke all on public.ai_daily_usage from anon, authenticated;

-- Current daily limit (falls back to 10 if the setting is missing or invalid).
create or replace function public.ai_daily_limit()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select case when jsonb_typeof(s.value) = 'number'
                 then greatest(0, least(1000, (s.value #>> '{}')::numeric::integer))
            end
       from public.platform_settings s
      where s.key = 'ai_daily_limit'),
    10
  );
$$;

-- Reserve one generation for the user today. Returns whether it was allowed,
-- the count after the call and the limit.
create or replace function public.consume_ai_quota(p_user_id uuid)
returns table (allowed boolean, used integer, daily_limit integer)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_limit integer := public.ai_daily_limit();
  v_today date := (now() at time zone 'utc')::date;
  v_count integer;
begin
  if p_user_id is null then
    raise exception 'user id required' using errcode = '22004';
  end if;

  if v_limit > 0 then
    insert into public.ai_daily_usage as u (user_id, usage_date, count)
    values (p_user_id, v_today, 1)
    on conflict (user_id, usage_date) do update
      set count = u.count + 1, updated_at = now()
      where u.count < v_limit
    returning u.count into v_count;
  end if;

  if v_count is not null then
    return query select true, v_count, v_limit;
  else
    select u.count into v_count
      from public.ai_daily_usage u
     where u.user_id = p_user_id and u.usage_date = v_today;
    return query select false, coalesce(v_count, 0), v_limit;
  end if;
end;
$$;

-- Give back a reservation when generation failed (provider or output error).
create or replace function public.refund_ai_quota(p_user_id uuid)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  update public.ai_daily_usage
     set count = greatest(count - 1, 0), updated_at = now()
   where user_id = p_user_id
     and usage_date = (now() at time zone 'utc')::date;
$$;

-- Read-only quota status for the user (used to show remaining generations).
create or replace function public.get_ai_quota(p_user_id uuid)
returns table (used integer, daily_limit integer)
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
           (select u.count from public.ai_daily_usage u
             where u.user_id = p_user_id
               and u.usage_date = (now() at time zone 'utc')::date),
           0),
         public.ai_daily_limit();
$$;

-- These take a user id, so they must never be callable by API roles:
-- only the Edge Function's service role, after it has verified the JWT.
revoke execute on function public.ai_daily_limit() from public, anon, authenticated;
revoke execute on function public.consume_ai_quota(uuid) from public, anon, authenticated;
revoke execute on function public.refund_ai_quota(uuid) from public, anon, authenticated;
revoke execute on function public.get_ai_quota(uuid) from public, anon, authenticated;
grant execute on function public.ai_daily_limit() to service_role;
grant execute on function public.consume_ai_quota(uuid) to service_role;
grant execute on function public.refund_ai_quota(uuid) to service_role;
grant execute on function public.get_ai_quota(uuid) to service_role;

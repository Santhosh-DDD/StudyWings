-- StudyWings — 0010 admin extras
-- Admin-only, audited operations for the admin dashboard, user management,
-- AI usage statistics and platform settings. Every function checks
-- public.is_admin() itself; frontend role checks are UX only.

-- ---------------------------------------------------------------------------
-- Dashboard statistics (real counts only)
-- ---------------------------------------------------------------------------
create or replace function public.admin_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today timestamptz := date_trunc('day', now() at time zone 'utc') at time zone 'utc';
begin
  if not public.is_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'users_by_role', (
      select jsonb_build_object(
        'student',     count(*) filter (where role = 'student'),
        'contributor', count(*) filter (where role = 'contributor'),
        'admin',       count(*) filter (where role = 'admin'),
        'inactive',    count(*) filter (where not is_active),
        'total',       count(*))
      from public.profiles),
    'resources', (
      select jsonb_build_object(
        'published', count(*) filter (where deleted_at is null),
        'deleted',   count(*) filter (where deleted_at is not null))
      from public.resources),
    'submissions_by_status', (
      select jsonb_build_object(
        'pending',  count(*) filter (where status = 'pending'),
        'approved', count(*) filter (where status = 'approved'),
        'rejected', count(*) filter (where status = 'rejected'))
      from public.resource_submissions),
    'pending_contributor_requests',
      (select count(*) from public.contributor_requests where status = 'pending'),
    'open_reports',
      (select count(*) from public.content_reports where status = 'open'),
    -- "AI calls" = requests that reached the model provider (not cache hits,
    -- quota refusals or rejected input).
    'ai_calls_today', (
      select count(*) from public.ai_usage_logs
       where created_at >= v_today
         and status in ('success', 'invalid_output', 'provider_error')),
    'ai_calls_7d', (
      select count(*) from public.ai_usage_logs
       where created_at >= v_today - interval '6 days'
         and status in ('success', 'invalid_output', 'provider_error'))
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- User list (profiles + auth email + latest contributor request)
-- ---------------------------------------------------------------------------
create or replace function public.admin_list_users(
  p_search text default null,
  p_role text default null,
  p_request_status text default null,
  p_limit integer default 20,
  p_offset integer default 0
)
returns table (
  id uuid,
  email text,
  full_name text,
  role text,
  is_active boolean,
  created_at timestamptz,
  last_sign_in_at timestamptz,
  request_id uuid,
  request_status text,
  request_message text,
  request_created_at timestamptz,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_search text := nullif(left(btrim(coalesce(p_search, '')), 100), '');
  v_pattern text;
begin
  if not public.is_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if p_role is not null and p_role not in ('student', 'contributor', 'admin') then
    raise exception 'invalid role filter' using errcode = '22023';
  end if;
  if p_request_status is not null and p_request_status not in ('pending', 'approved', 'rejected') then
    raise exception 'invalid request status filter' using errcode = '22023';
  end if;

  if v_search is not null then
    -- Escape LIKE wildcards so the search is literal.
    v_pattern := '%' || replace(replace(replace(v_search, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;

  return query
  with latest as (
    select distinct on (cr.user_id) cr.user_id, cr.id, cr.status, cr.message, cr.created_at
      from public.contributor_requests cr
     order by cr.user_id, cr.created_at desc
  )
  select p.id, u.email::text, p.full_name, p.role, p.is_active, p.created_at, u.last_sign_in_at,
         l.id, l.status, l.message, l.created_at,
         count(*) over ()
    from public.profiles p
    join auth.users u on u.id = p.id
    left join latest l on l.user_id = p.id
   where (p_role is null or p.role = p_role)
     and (p_request_status is null or l.status = p_request_status)
     and (v_pattern is null
          or u.email ilike v_pattern
          or coalesce(p.full_name, '') ilike v_pattern)
   order by (l.status = 'pending') desc nulls last, p.created_at desc
   limit greatest(1, least(coalesce(p_limit, 20), 100))
  offset greatest(0, coalesce(p_offset, 0));
end;
$$;

-- ---------------------------------------------------------------------------
-- Role change (admin only, audited)
-- ---------------------------------------------------------------------------
create or replace function public.admin_set_user_role(p_user_id uuid, p_role text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_old public.profiles;
begin
  if not public.is_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if p_role not in ('student', 'contributor', 'admin') then
    raise exception 'invalid role' using errcode = '22023';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'you cannot change your own role' using errcode = '42501', hint = 'self';
  end if;

  select * into v_old from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'user not found' using errcode = 'P0002';
  end if;
  if v_old.role = p_role then
    return;
  end if;
  if v_old.role = 'admin' and v_old.is_active and (
       select count(*) from public.profiles where role = 'admin' and is_active and id <> p_user_id
     ) = 0 then
    raise exception 'at least one active admin is required' using errcode = 'P0001', hint = 'last_admin';
  end if;

  update public.profiles set role = p_role where id = p_user_id;

  -- A user given contributor access no longer needs their pending request.
  if p_role in ('contributor', 'admin') then
    update public.contributor_requests
       set status = 'approved', reviewed_by = auth.uid(), reviewed_at = now(), rejection_reason = null
     where user_id = p_user_id and status = 'pending';
  end if;

  perform public.log_admin_action(
    'profile.role_change', 'profiles', p_user_id,
    jsonb_build_object('role', v_old.role),
    jsonb_build_object('role', p_role));
end;
$$;

-- ---------------------------------------------------------------------------
-- Activate / deactivate (admin only, audited)
-- ---------------------------------------------------------------------------
create or replace function public.admin_set_user_active(p_user_id uuid, p_active boolean)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_old public.profiles;
begin
  if not public.is_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if p_active is null then
    raise exception 'active flag required' using errcode = '22004';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'you cannot deactivate your own account' using errcode = '42501', hint = 'self';
  end if;

  select * into v_old from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'user not found' using errcode = 'P0002';
  end if;
  if v_old.is_active = p_active then
    return;
  end if;
  if not p_active and v_old.role = 'admin' and (
       select count(*) from public.profiles where role = 'admin' and is_active and id <> p_user_id
     ) = 0 then
    raise exception 'at least one active admin is required' using errcode = 'P0001', hint = 'last_admin';
  end if;

  update public.profiles set is_active = p_active where id = p_user_id;

  perform public.log_admin_action(
    case when p_active then 'profile.activate' else 'profile.deactivate' end,
    'profiles', p_user_id,
    jsonb_build_object('is_active', v_old.is_active),
    jsonb_build_object('is_active', p_active));
end;
$$;

-- ---------------------------------------------------------------------------
-- AI usage statistics (admin only)
-- ---------------------------------------------------------------------------
create or replace function public.admin_ai_usage(p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_days integer := greatest(1, least(coalesce(p_days, 30), 90));
  v_today date := (now() at time zone 'utc')::date;
  v_start date := v_today - (v_days - 1);
  v_since timestamptz := v_start::timestamp at time zone 'utc';
begin
  if not public.is_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'days', v_days,
    'daily', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'date', d.day::date,
               'calls', coalesce(s.calls, 0),
               'cache_hits', coalesce(s.cache_hits, 0),
               'failures', coalesce(s.failures, 0))
             order by d.day), '[]'::jsonb)
        from generate_series(v_start, v_today, interval '1 day') as d(day)
        left join (
          select (l.created_at at time zone 'utc')::date as day,
                 count(*) filter (where l.status in ('success', 'invalid_output', 'provider_error')) as calls,
                 count(*) filter (where l.status = 'cache_hit') as cache_hits,
                 count(*) filter (where l.status in ('invalid_output', 'provider_error')) as failures
            from public.ai_usage_logs l
           where l.created_at >= v_since
           group by 1
        ) s on s.day = d.day::date),
    'totals', (
      select jsonb_build_object(
               'calls', count(*) filter (where status in ('success', 'invalid_output', 'provider_error')),
               'successes', count(*) filter (where status = 'success'),
               'cache_hits', count(*) filter (where status = 'cache_hit'),
               'failures', count(*) filter (where status in ('invalid_output', 'provider_error')),
               'quota_refusals', count(*) filter (where status = 'quota_exceeded'),
               'input_tokens', coalesce(sum(input_tokens), 0),
               'output_tokens', coalesce(sum(output_tokens), 0))
        from public.ai_usage_logs
       where created_at >= v_since),
    'top_users', (
      select coalesce(jsonb_agg(t order by t.calls desc, t.cache_hits desc), '[]'::jsonb)
        from (
          select l.user_id,
                 u.email::text as email,
                 p.full_name,
                 count(*) filter (where l.status in ('success', 'invalid_output', 'provider_error')) as calls,
                 count(*) filter (where l.status = 'cache_hit') as cache_hits
            from public.ai_usage_logs l
            left join public.profiles p on p.id = l.user_id
            left join auth.users u on u.id = l.user_id
           where l.created_at >= v_since and l.user_id is not null
           group by l.user_id, u.email, p.full_name
           order by calls desc, cache_hits desc
           limit 10
        ) t)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- platform_settings: server-side validation of known keys
-- (admin-only update is already enforced by RLS; changes are audited by trigger)
-- ---------------------------------------------------------------------------
create or replace function public.validate_platform_setting()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_num numeric;
begin
  if new.key in ('ai_daily_limit', 'max_upload_mb') then
    if jsonb_typeof(new.value) <> 'number' then
      raise exception '% must be a number', new.key using errcode = '22023', hint = new.key;
    end if;
    v_num := (new.value #>> '{}')::numeric;
    if v_num <> trunc(v_num) then
      raise exception '% must be a whole number', new.key using errcode = '22023', hint = new.key;
    end if;
    if new.key = 'ai_daily_limit' and (v_num < 0 or v_num > 1000) then
      raise exception 'ai_daily_limit must be between 0 and 1000' using errcode = '22023', hint = new.key;
    end if;
    -- 20 MB is the hard ceiling set by the storage bucket and table checks.
    if new.key = 'max_upload_mb' and (v_num < 1 or v_num > 20) then
      raise exception 'max_upload_mb must be between 1 and 20' using errcode = '22023', hint = new.key;
    end if;
  end if;
  return new;
end;
$$;

revoke execute on function public.validate_platform_setting() from public, anon, authenticated;

drop trigger if exists platform_settings_validate on public.platform_settings;
create trigger platform_settings_validate
  before insert or update on public.platform_settings
  for each row execute function public.validate_platform_setting();

-- Enforce max_upload_mb for new or replaced submission files (below the
-- 20 MB bucket ceiling). Runs alongside validate_submission_file from 0006.
create or replace function public.enforce_upload_size_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit_mb integer;
begin
  if tg_op = 'UPDATE' and new.file_size_bytes is not distinct from old.file_size_bytes
     and new.storage_path is not distinct from old.storage_path then
    return new;
  end if;
  select case when jsonb_typeof(s.value) = 'number'
              then least(20, greatest(1, (s.value #>> '{}')::numeric::integer)) end
    into v_limit_mb
    from public.platform_settings s
   where s.key = 'max_upload_mb';
  if new.file_size_bytes > coalesce(v_limit_mb, 20)::bigint * 1024 * 1024 then
    raise exception 'file exceeds the % MB upload limit', coalesce(v_limit_mb, 20)
      using errcode = '23514', hint = 'file_too_large';
  end if;
  return new;
end;
$$;

revoke execute on function public.enforce_upload_size_limit() from public, anon, authenticated;

drop trigger if exists resource_submissions_upload_limit on public.resource_submissions;
create trigger resource_submissions_upload_limit
  before insert or update on public.resource_submissions
  for each row execute function public.enforce_upload_size_limit();

-- ---------------------------------------------------------------------------
-- Function privileges: callable by signed-in users, refused inside unless admin.
-- ---------------------------------------------------------------------------
revoke execute on function public.admin_stats() from public, anon;
revoke execute on function public.admin_list_users(text, text, text, integer, integer) from public, anon;
revoke execute on function public.admin_set_user_role(uuid, text) from public, anon;
revoke execute on function public.admin_set_user_active(uuid, boolean) from public, anon;
revoke execute on function public.admin_ai_usage(integer) from public, anon;
grant execute on function public.admin_stats() to authenticated;
grant execute on function public.admin_list_users(text, text, text, integer, integer) to authenticated;
grant execute on function public.admin_set_user_role(uuid, text) to authenticated;
grant execute on function public.admin_set_user_active(uuid, boolean) to authenticated;
grant execute on function public.admin_ai_usage(integer) to authenticated;

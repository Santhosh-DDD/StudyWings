-- StudyWings — 0008 home, contact and search

-- ---------------------------------------------------------------------------
-- contact_messages: anyone may send; only admins may read/manage.
-- ---------------------------------------------------------------------------
create table if not exists public.contact_messages (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references public.profiles (id) on delete set null,
  name        text not null check (char_length(btrim(name)) between 2 and 120),
  email       text not null check (char_length(email) <= 254 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  subject     text not null check (char_length(btrim(subject)) between 3 and 150),
  message     text not null check (char_length(btrim(message)) between 10 and 5000),
  status      text not null default 'new' check (status in ('new', 'read', 'archived')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists contact_messages_status_idx on public.contact_messages (status, created_at desc);
create index if not exists contact_messages_email_idx on public.contact_messages (lower(email), created_at desc);
create index if not exists contact_messages_user_idx on public.contact_messages (user_id);

drop trigger if exists contact_messages_updated_at on public.contact_messages;
create trigger contact_messages_updated_at before update on public.contact_messages
  for each row execute function public.set_updated_at();

-- Abuse limits (server-side): per sender and global per hour. user_id is
-- always taken from the JWT, never from the client.
create or replace function public.guard_contact_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.user_id := auth.uid();
  new.email := lower(btrim(new.email));
  new.name := btrim(new.name);
  new.subject := btrim(new.subject);
  new.message := btrim(new.message);
  new.status := 'new';

  if (select count(*) from public.contact_messages
       where created_at > now() - interval '1 hour'
         and (lower(email) = new.email or (new.user_id is not null and user_id = new.user_id))) >= 3 then
    raise exception 'too many messages' using errcode = 'P0001', hint = 'rate_limited';
  end if;
  if (select count(*) from public.contact_messages where created_at > now() - interval '1 hour') >= 100 then
    raise exception 'contact form temporarily unavailable' using errcode = 'P0001', hint = 'rate_limited_global';
  end if;
  return new;
end;
$$;
revoke execute on function public.guard_contact_message() from public, anon, authenticated;

drop trigger if exists contact_messages_guard on public.contact_messages;
create trigger contact_messages_guard before insert on public.contact_messages
  for each row execute function public.guard_contact_message();

alter table public.contact_messages enable row level security;
revoke all on public.contact_messages from anon, authenticated;
grant insert (name, email, subject, message) on public.contact_messages to anon, authenticated;
grant select on public.contact_messages to authenticated;
grant update (status) on public.contact_messages to authenticated;

drop policy if exists "contact_messages: anyone can send" on public.contact_messages;
create policy "contact_messages: anyone can send" on public.contact_messages
  for insert to anon, authenticated with check (true);
drop policy if exists "contact_messages: admin read" on public.contact_messages;
create policy "contact_messages: admin read" on public.contact_messages
  for select to authenticated using ((select public.is_admin()));
drop policy if exists "contact_messages: admin update" on public.contact_messages;
create policy "contact_messages: admin update" on public.contact_messages
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- search_catalog: subjects (code/name) and unit topics, ranked with pg_trgm.
-- Input is trimmed, length-checked and LIKE-escaped; results are capped.
-- SECURITY INVOKER: catalog tables are publicly readable under RLS.
-- ---------------------------------------------------------------------------
create or replace function public.search_catalog(q text, max_results integer default 10)
returns table (
  kind text,
  subject_id uuid,
  subject_code text,
  subject_name text,
  unit_id uuid,
  unit_number smallint,
  topic_title text,
  semester_number smallint,
  regulation_code text,
  department_code text,
  score real
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_q text := btrim(coalesce(q, ''));
  v_like text;
  v_limit integer := least(greatest(coalesce(max_results, 10), 1), 20);
begin
  if char_length(v_q) < 2 then
    return;
  end if;
  v_q := left(v_q, 100);
  v_like := '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%';

  return query
  select * from (
    select 'subject'::text, s.id, s.code, s.name, null::uuid, null::smallint, null::text,
           sem.number, reg.code, dep.code,
           greatest(
             extensions.similarity(lower(s.code), lower(v_q)) + case when s.code ilike v_like then 1 else 0 end,
             extensions.word_similarity(lower(v_q), lower(s.name)) + case when s.name ilike v_like then 0.5 else 0 end
           )::real
      from public.subjects s
      join public.semesters sem on sem.id = s.semester_id
      join public.regulations reg on reg.id = sem.regulation_id
      join public.departments dep on dep.id = reg.department_id
     where s.code ilike v_like
        or s.name ilike v_like
        or extensions.word_similarity(lower(v_q), lower(s.name)) > 0.4
    union all
    select 'topic'::text, s.id, s.code, s.name, u.id, u.unit_number, t.title,
           sem.number, reg.code, dep.code,
           (extensions.word_similarity(lower(v_q), lower(t.title)) + case when t.title ilike v_like then 0.5 else 0 end)::real
      from public.unit_topics t
      join public.units u on u.id = t.unit_id
      join public.subjects s on s.id = u.subject_id
      join public.semesters sem on sem.id = s.semester_id
      join public.regulations reg on reg.id = sem.regulation_id
      join public.departments dep on dep.id = reg.department_id
     where t.title ilike v_like
        or extensions.word_similarity(lower(v_q), lower(t.title)) > 0.4
  ) results (kind, subject_id, subject_code, subject_name, unit_id, unit_number, topic_title,
             semester_number, regulation_code, department_code, score)
  order by score desc, subject_code, unit_number nulls first
  limit v_limit;
end;
$$;

grant execute on function public.search_catalog(text, integer) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- popular_subjects: real view data only. Counts distinct users whose recent
-- views (recently_viewed keeps each user's latest 20) include a live resource
-- of the subject. Aggregate only — no user data is returned.
-- ---------------------------------------------------------------------------
create or replace function public.popular_subjects(max_results integer default 6)
returns table (subject_id uuid, subject_code text, subject_name text, department_code text, viewer_count integer)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.code, s.name, dep.code, count(distinct rv.user_id)::integer
    from public.recently_viewed rv
    join public.resources r on r.id = rv.resource_id and r.deleted_at is null
    join public.subjects s on s.id = r.subject_id
    join public.semesters sem on sem.id = s.semester_id
    join public.regulations reg on reg.id = sem.regulation_id
    join public.departments dep on dep.id = reg.department_id
   where rv.viewed_at > now() - interval '60 days'
   group by s.id, s.code, s.name, dep.code
   order by count(distinct rv.user_id) desc, s.code
   limit least(greatest(coalesce(max_results, 6), 1), 12);
$$;

revoke execute on function public.popular_subjects(integer) from public;
grant execute on function public.popular_subjects(integer) to anon, authenticated;

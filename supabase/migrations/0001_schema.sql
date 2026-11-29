-- StudyWings — 0001 schema
-- Tables, constraints, indexes, helper functions and triggers.
-- RLS policies and grants live in 0002_rls.sql; storage in 0003_storage.sql.

create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------------
-- Generic trigger: updated_at
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text check (full_name is null or char_length(full_name) <= 120),
  role        text not null default 'student'
              check (role in ('student', 'contributor', 'admin')),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index profiles_role_idx on public.profiles (role);

-- Authorization helpers. SECURITY DEFINER so they can read profiles without
-- recursing through profiles RLS. Only an active profile counts.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin' and p.is_active
  );
$$;

create or replace function public.is_contributor()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role in ('contributor', 'admin') and p.is_active
  );
$$;

-- Defense in depth on top of column grants: API roles can never change
-- role / is_active / id directly. Trusted SECURITY DEFINER functions run as
-- the function owner and are therefore allowed.
create or replace function public.protect_profile_privileged_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated')
     and (new.role is distinct from old.role
          or new.is_active is distinct from old.is_active
          or new.id is distinct from old.id) then
    raise exception 'privileged profile fields cannot be changed directly'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- contributor_requests (separate from profiles.role)
-- ---------------------------------------------------------------------------
create table public.contributor_requests (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references public.profiles (id) on delete cascade,
  status            text not null default 'pending'
                    check (status in ('pending', 'approved', 'rejected')),
  message           text check (message is null or char_length(message) <= 1000),
  rejection_reason  text check (rejection_reason is null or char_length(rejection_reason) <= 1000),
  reviewed_by       uuid references public.profiles (id) on delete set null,
  reviewed_at       timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint contributor_requests_rejection_reason_required
    check (status <> 'rejected' or char_length(btrim(coalesce(rejection_reason, ''))) > 0),
  constraint contributor_requests_review_fields
    check (status = 'pending' or reviewed_at is not null)
);
create unique index contributor_requests_one_pending_idx
  on public.contributor_requests (user_id) where status = 'pending';
create index contributor_requests_user_idx on public.contributor_requests (user_id, created_at desc);
create index contributor_requests_status_idx on public.contributor_requests (status, created_at);
create index contributor_requests_reviewed_by_idx on public.contributor_requests (reviewed_by);

-- ---------------------------------------------------------------------------
-- Academic catalog: departments > regulations > semesters > subjects > units > unit_topics
-- ---------------------------------------------------------------------------
create table public.departments (
  id           uuid primary key default gen_random_uuid(),
  code         text not null check (char_length(btrim(code)) between 1 and 16),
  name         text not null check (char_length(btrim(name)) between 2 and 120),
  description  text check (description is null or char_length(description) <= 2000),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create unique index departments_code_key on public.departments (upper(code));
create unique index departments_name_key on public.departments (lower(name));

create table public.regulations (
  id              uuid primary key default gen_random_uuid(),
  department_id   uuid not null references public.departments (id) on delete restrict,
  code            text not null check (char_length(btrim(code)) between 1 and 32),
  name            text check (name is null or char_length(name) <= 120),
  effective_year  smallint check (effective_year is null or effective_year between 1990 and 2100),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create unique index regulations_dept_code_key on public.regulations (department_id, upper(code));

create table public.semesters (
  id             uuid primary key default gen_random_uuid(),
  regulation_id  uuid not null references public.regulations (id) on delete restrict,
  number         smallint not null check (number between 1 and 12),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint semesters_regulation_number_key unique (regulation_id, number)
);

create table public.subjects (
  id           uuid primary key default gen_random_uuid(),
  semester_id  uuid not null references public.semesters (id) on delete restrict,
  code         text not null check (char_length(btrim(code)) between 1 and 32),
  name         text not null check (char_length(btrim(name)) between 2 and 200),
  credits      numeric(3, 1) check (credits is null or credits between 0 and 30),
  description  text check (description is null or char_length(description) <= 4000),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create unique index subjects_semester_code_key on public.subjects (semester_id, upper(code));
create index subjects_name_trgm_idx on public.subjects using gin (name extensions.gin_trgm_ops);
create index subjects_code_trgm_idx on public.subjects using gin (code extensions.gin_trgm_ops);

create table public.units (
  id           uuid primary key default gen_random_uuid(),
  subject_id   uuid not null references public.subjects (id) on delete cascade,
  unit_number  smallint not null check (unit_number between 1 and 20),
  title        text not null check (char_length(btrim(title)) between 2 and 200),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint units_subject_number_key unique (subject_id, unit_number),
  -- target for composite FKs guaranteeing unit belongs to the given subject
  constraint units_id_subject_key unique (id, subject_id)
);

create table public.unit_topics (
  id          uuid primary key default gen_random_uuid(),
  unit_id     uuid not null references public.units (id) on delete cascade,
  position    smallint not null check (position >= 1),
  title       text not null check (char_length(btrim(title)) between 2 and 300),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  -- deferrable so topics can be reordered inside one transaction
  constraint unit_topics_unit_position_key unique (unit_id, position)
    deferrable initially deferred
);
create index unit_topics_title_trgm_idx on public.unit_topics using gin (title extensions.gin_trgm_ops);

-- ---------------------------------------------------------------------------
-- resource_submissions (contributor uploads; never shown to students)
-- ---------------------------------------------------------------------------
create table public.resource_submissions (
  id                uuid primary key default gen_random_uuid(),
  contributor_id    uuid not null references public.profiles (id) on delete cascade,
  subject_id        uuid not null references public.subjects (id) on delete restrict,
  unit_id           uuid,
  resource_type     text not null check (resource_type in ('notes', 'pyq', 'syllabus')),
  title             text not null check (char_length(btrim(title)) between 3 and 200),
  description       text check (description is null or char_length(description) <= 2000),
  storage_path      text not null unique,
  file_size_bytes   bigint not null check (file_size_bytes > 0 and file_size_bytes <= 20971520),
  mime_type         text not null default 'application/pdf' check (mime_type = 'application/pdf'),
  file_sha256       text check (file_sha256 is null or file_sha256 ~ '^[a-f0-9]{64}$'),
  status            text not null default 'pending'
                    check (status in ('pending', 'approved', 'rejected')),
  rejection_reason  text check (rejection_reason is null or char_length(rejection_reason) <= 1000),
  reviewed_by       uuid references public.profiles (id) on delete set null,
  reviewed_at       timestamptz,
  submitted_at      timestamptz not null default now(),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint resource_submissions_unit_fk
    foreign key (unit_id, subject_id) references public.units (id, subject_id) on delete restrict,
  constraint resource_submissions_unit_required
    check (resource_type = 'syllabus' or unit_id is not null),
  constraint resource_submissions_rejection_reason_required
    check (status <> 'rejected' or char_length(btrim(coalesce(rejection_reason, ''))) > 0),
  constraint resource_submissions_path_in_own_folder
    check (storage_path like 'pending/' || contributor_id::text || '/%')
);
create index resource_submissions_contributor_idx
  on public.resource_submissions (contributor_id, created_at desc);
create index resource_submissions_status_idx
  on public.resource_submissions (status, submitted_at);
create index resource_submissions_subject_idx on public.resource_submissions (subject_id);
create index resource_submissions_unit_idx on public.resource_submissions (unit_id, subject_id);
create index resource_submissions_reviewed_by_idx on public.resource_submissions (reviewed_by);
create unique index resource_submissions_dedupe_idx
  on public.resource_submissions (contributor_id, file_sha256) where file_sha256 is not null;

-- When a contributor edits a rejected submission it returns to pending.
-- Status itself is not writable by API roles (see column grants in 0002).
create or replace function public.handle_submission_contributor_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user = 'authenticated' and old.status = 'rejected' then
    new.status := 'pending';
    new.rejection_reason := null;
    new.reviewed_by := null;
    new.reviewed_at := null;
    new.submitted_at := now();
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- resources (published records; traceable to the source submission)
-- ---------------------------------------------------------------------------
create table public.resources (
  id               uuid primary key default gen_random_uuid(),
  submission_id    uuid unique references public.resource_submissions (id) on delete set null,
  subject_id       uuid not null references public.subjects (id) on delete restrict,
  unit_id          uuid,
  resource_type    text not null check (resource_type in ('notes', 'pyq', 'syllabus')),
  title            text not null check (char_length(btrim(title)) between 3 and 200),
  description      text check (description is null or char_length(description) <= 2000),
  storage_path     text not null unique,
  file_size_bytes  bigint not null check (file_size_bytes > 0 and file_size_bytes <= 20971520),
  allow_download   boolean not null default true,
  uploaded_by      uuid references public.profiles (id) on delete set null,
  approved_by      uuid references public.profiles (id) on delete set null,
  published_at     timestamptz not null default now(),
  deleted_at       timestamptz,
  deleted_by       uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint resources_unit_fk
    foreign key (unit_id, subject_id) references public.units (id, subject_id) on delete restrict,
  constraint resources_unit_required
    check (resource_type = 'syllabus' or unit_id is not null)
);
create index resources_subject_type_idx
  on public.resources (subject_id, resource_type, published_at desc) where deleted_at is null;
create index resources_unit_type_idx
  on public.resources (unit_id, resource_type, published_at desc) where deleted_at is null;
create index resources_unit_fk_idx on public.resources (unit_id, subject_id);
create index resources_uploaded_by_idx on public.resources (uploaded_by);
create index resources_approved_by_idx on public.resources (approved_by);
create index resources_deleted_by_idx on public.resources (deleted_by);

-- ---------------------------------------------------------------------------
-- AI practice
-- ---------------------------------------------------------------------------
create table public.practice_generation_cache (
  id              uuid primary key default gen_random_uuid(),
  cache_key       text not null unique,
  unit_id         uuid not null references public.units (id) on delete cascade,
  question_type   text not null check (question_type in ('2', '13', '16')),
  question_count  smallint not null check (question_count between 1 and 10),
  topic_set_hash  text not null,
  prompt_version  text not null,
  model           text not null,
  created_at      timestamptz not null default now()
);
create index practice_generation_cache_unit_idx on public.practice_generation_cache (unit_id);

create table public.practice_questions (
  id             uuid primary key default gen_random_uuid(),
  unit_id        uuid not null references public.units (id) on delete cascade,
  cache_id       uuid references public.practice_generation_cache (id) on delete set null,
  question       text not null check (char_length(question) between 1 and 4000),
  model_answer   text not null check (char_length(model_answer) between 1 and 20000),
  topic          text not null check (char_length(topic) between 1 and 300),
  question_type  text not null check (question_type in ('2', '13', '16')),
  difficulty     text not null check (difficulty in ('easy', 'medium', 'hard')),
  created_by     uuid references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now()
);
create index practice_questions_unit_idx on public.practice_questions (unit_id, created_at desc);
create index practice_questions_cache_idx on public.practice_questions (cache_id);
create index practice_questions_created_by_idx on public.practice_questions (created_by);

create table public.ai_usage_logs (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid references public.profiles (id) on delete set null,
  unit_id         uuid references public.units (id) on delete set null,
  question_type   text check (question_type is null or question_type in ('2', '13', '16')),
  question_count  smallint check (question_count is null or question_count between 1 and 10),
  cache_hit       boolean not null default false,
  status          text not null check (status in (
                    'success', 'cache_hit', 'invalid_output', 'provider_error',
                    'quota_exceeded', 'rejected')),
  model           text,
  input_tokens    integer check (input_tokens is null or input_tokens >= 0),
  output_tokens   integer check (output_tokens is null or output_tokens >= 0),
  latency_ms      integer check (latency_ms is null or latency_ms >= 0),
  error_code      text check (error_code is null or char_length(error_code) <= 100),
  created_at      timestamptz not null default now()
);
create index ai_usage_logs_user_idx on public.ai_usage_logs (user_id, created_at desc);
create index ai_usage_logs_created_idx on public.ai_usage_logs (created_at);
create index ai_usage_logs_unit_idx on public.ai_usage_logs (unit_id);

-- ---------------------------------------------------------------------------
-- bookmarks & recently_viewed (private per user)
-- ---------------------------------------------------------------------------
create table public.bookmarks (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references public.profiles (id) on delete cascade,
  target_type           text not null check (target_type in ('subject', 'resource', 'practice_question')),
  subject_id            uuid references public.subjects (id) on delete cascade,
  resource_id           uuid references public.resources (id) on delete cascade,
  practice_question_id  uuid references public.practice_questions (id) on delete cascade,
  created_at            timestamptz not null default now(),
  constraint bookmarks_exactly_one_target check (
    (target_type = 'subject' and subject_id is not null
       and resource_id is null and practice_question_id is null)
    or (target_type = 'resource' and resource_id is not null
       and subject_id is null and practice_question_id is null)
    or (target_type = 'practice_question' and practice_question_id is not null
       and subject_id is null and resource_id is null)
  )
);
create index bookmarks_user_idx on public.bookmarks (user_id, target_type, created_at desc);
create unique index bookmarks_user_subject_key
  on public.bookmarks (user_id, subject_id) where subject_id is not null;
create unique index bookmarks_user_resource_key
  on public.bookmarks (user_id, resource_id) where resource_id is not null;
create unique index bookmarks_user_question_key
  on public.bookmarks (user_id, practice_question_id) where practice_question_id is not null;
create index bookmarks_subject_idx on public.bookmarks (subject_id);
create index bookmarks_resource_idx on public.bookmarks (resource_id);
create index bookmarks_question_idx on public.bookmarks (practice_question_id);

create table public.recently_viewed (
  user_id      uuid not null references public.profiles (id) on delete cascade,
  resource_id  uuid not null references public.resources (id) on delete cascade,
  viewed_at    timestamptz not null default now(),
  primary key (user_id, resource_id)
);
create index recently_viewed_user_idx on public.recently_viewed (user_id, viewed_at desc);
create index recently_viewed_resource_idx on public.recently_viewed (resource_id);

-- ---------------------------------------------------------------------------
-- content_reports
-- ---------------------------------------------------------------------------
create table public.content_reports (
  id                    uuid primary key default gen_random_uuid(),
  reporter_id           uuid not null references public.profiles (id) on delete cascade,
  target_type           text not null check (target_type in ('resource', 'subject', 'practice_question')),
  resource_id           uuid references public.resources (id) on delete cascade,
  subject_id            uuid references public.subjects (id) on delete cascade,
  practice_question_id  uuid references public.practice_questions (id) on delete cascade,
  reason                text not null check (reason in (
                          'incorrect_material', 'broken_pdf', 'wrong_syllabus', 'wrong_ai_answer')),
  details               text check (details is null or char_length(details) <= 2000),
  status                text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  admin_note            text check (admin_note is null or char_length(admin_note) <= 2000),
  resolved_by           uuid references public.profiles (id) on delete set null,
  resolved_at           timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint content_reports_exactly_one_target check (
    (target_type = 'resource' and resource_id is not null
       and subject_id is null and practice_question_id is null)
    or (target_type = 'subject' and subject_id is not null
       and resource_id is null and practice_question_id is null)
    or (target_type = 'practice_question' and practice_question_id is not null
       and resource_id is null and subject_id is null)
  ),
  constraint content_reports_resolution check (status = 'open' or resolved_at is not null)
);
create index content_reports_status_idx on public.content_reports (status, created_at desc);
create index content_reports_reporter_idx on public.content_reports (reporter_id, created_at desc);
create index content_reports_resource_idx on public.content_reports (resource_id);
create index content_reports_subject_idx on public.content_reports (subject_id);
create index content_reports_question_idx on public.content_reports (practice_question_id);
create index content_reports_resolved_by_idx on public.content_reports (resolved_by);
-- one open report per user per target
create unique index content_reports_open_resource_key
  on public.content_reports (reporter_id, resource_id) where status = 'open' and resource_id is not null;
create unique index content_reports_open_subject_key
  on public.content_reports (reporter_id, subject_id) where status = 'open' and subject_id is not null;
create unique index content_reports_open_question_key
  on public.content_reports (reporter_id, practice_question_id)
  where status = 'open' and practice_question_id is not null;

-- resolver identity/time come from the server, not the client
create or replace function public.handle_content_report_resolution()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    if new.status in ('resolved', 'dismissed') then
      new.resolved_by := auth.uid();
      new.resolved_at := now();
    else
      new.resolved_by := null;
      new.resolved_at := null;
    end if;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- admin_audit_logs (append-only)
-- ---------------------------------------------------------------------------
create table public.admin_audit_logs (
  id           uuid primary key default gen_random_uuid(),
  actor_id     uuid references public.profiles (id) on delete set null,
  action       text not null check (char_length(action) between 1 and 100),
  entity_type  text not null check (char_length(entity_type) between 1 and 100),
  entity_id    uuid,
  old_data     jsonb,
  new_data     jsonb,
  created_at   timestamptz not null default now()
);
create index admin_audit_logs_created_idx on public.admin_audit_logs (created_at desc);
create index admin_audit_logs_entity_idx on public.admin_audit_logs (entity_type, entity_id);
create index admin_audit_logs_actor_idx on public.admin_audit_logs (actor_id, created_at desc);

-- Internal helper for trusted functions; not executable by API roles.
create or replace function public.log_admin_action(
  p_action text,
  p_entity_type text,
  p_entity_id uuid,
  p_old jsonb default null,
  p_new jsonb default null
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.admin_audit_logs (actor_id, action, entity_type, entity_id, old_data, new_data)
  values (auth.uid(), p_action, p_entity_type, p_entity_id, p_old, p_new);
$$;

-- Generic row-change audit trigger.
create or replace function public.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
begin
  insert into public.admin_audit_logs (actor_id, action, entity_type, entity_id, old_data, new_data)
  values (
    auth.uid(),
    lower(tg_op),
    tg_table_name,
    (coalesce(v_new, v_old) ->> 'id')::uuid,
    v_old,
    v_new
  );
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- platform_settings
-- ---------------------------------------------------------------------------
create table public.platform_settings (
  key          text primary key check (key ~ '^[a-z0-9_]{2,64}$'),
  value        jsonb not null,
  description  text check (description is null or char_length(description) <= 500),
  updated_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create or replace function public.set_updated_by()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_by := auth.uid();
  return new;
end;
$$;

-- Platform configuration defaults (not academic content).
insert into public.platform_settings (key, value, description) values
  ('ai_daily_limit', '10'::jsonb, 'Maximum AI practice generations per user per day'),
  ('max_upload_mb', '20'::jsonb, 'Maximum PDF upload size in megabytes')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- New auth user -> profile (+ optional pending contributor request)
-- Role is never taken from user metadata.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, left(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), 120));

  if coalesce(new.raw_user_meta_data ->> 'wants_contributor', 'false') = 'true' then
    insert into public.contributor_requests (user_id, message)
    values (new.id, left(nullif(btrim(new.raw_user_meta_data ->> 'contributor_message'), ''), 1000));
  end if;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Admin-only: review a contributor request
-- ---------------------------------------------------------------------------
create or replace function public.review_contributor_request(
  p_request_id uuid,
  p_approve boolean,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.contributor_requests;
begin
  if not public.is_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  select * into r from public.contributor_requests where id = p_request_id for update;
  if not found then
    raise exception 'contributor request not found' using errcode = 'P0002';
  end if;
  if r.status <> 'pending' then
    raise exception 'contributor request already reviewed' using errcode = 'P0001';
  end if;
  if r.user_id = auth.uid() then
    raise exception 'cannot review your own request' using errcode = '42501';
  end if;

  if p_approve then
    update public.contributor_requests
       set status = 'approved', reviewed_by = auth.uid(), reviewed_at = now(), rejection_reason = null
     where id = p_request_id;
    -- only promote students; never downgrade an admin
    update public.profiles set role = 'contributor'
     where id = r.user_id and role = 'student';
  else
    if p_reason is null or char_length(btrim(p_reason)) = 0 then
      raise exception 'rejection reason is required' using errcode = '22023';
    end if;
    update public.contributor_requests
       set status = 'rejected', reviewed_by = auth.uid(), reviewed_at = now(),
           rejection_reason = left(btrim(p_reason), 1000)
     where id = p_request_id;
  end if;

  perform public.log_admin_action(
    case when p_approve then 'contributor_request.approve' else 'contributor_request.reject' end,
    'contributor_requests',
    p_request_id,
    to_jsonb(r),
    (select to_jsonb(c) from public.contributor_requests c where c.id = p_request_id)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------
-- updated_at
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger contributor_requests_updated_at before update on public.contributor_requests
  for each row execute function public.set_updated_at();
create trigger departments_updated_at before update on public.departments
  for each row execute function public.set_updated_at();
create trigger regulations_updated_at before update on public.regulations
  for each row execute function public.set_updated_at();
create trigger semesters_updated_at before update on public.semesters
  for each row execute function public.set_updated_at();
create trigger subjects_updated_at before update on public.subjects
  for each row execute function public.set_updated_at();
create trigger units_updated_at before update on public.units
  for each row execute function public.set_updated_at();
create trigger unit_topics_updated_at before update on public.unit_topics
  for each row execute function public.set_updated_at();
create trigger resource_submissions_updated_at before update on public.resource_submissions
  for each row execute function public.set_updated_at();
create trigger resources_updated_at before update on public.resources
  for each row execute function public.set_updated_at();
create trigger content_reports_updated_at before update on public.content_reports
  for each row execute function public.set_updated_at();
create trigger platform_settings_updated_at before update on public.platform_settings
  for each row execute function public.set_updated_at();

-- business rules
create trigger profiles_protect_privileged before update on public.profiles
  for each row execute function public.protect_profile_privileged_columns();
create trigger resource_submissions_contributor_update before update on public.resource_submissions
  for each row execute function public.handle_submission_contributor_update();
create trigger content_reports_resolution before update on public.content_reports
  for each row execute function public.handle_content_report_resolution();
create trigger platform_settings_updated_by before update on public.platform_settings
  for each row execute function public.set_updated_by();

-- audit
create trigger departments_audit after insert or update or delete on public.departments
  for each row execute function public.audit_row_change();
create trigger regulations_audit after insert or update or delete on public.regulations
  for each row execute function public.audit_row_change();
create trigger semesters_audit after insert or update or delete on public.semesters
  for each row execute function public.audit_row_change();
create trigger subjects_audit after insert or update or delete on public.subjects
  for each row execute function public.audit_row_change();
create trigger units_audit after insert or update or delete on public.units
  for each row execute function public.audit_row_change();
create trigger unit_topics_audit after insert or update or delete on public.unit_topics
  for each row execute function public.audit_row_change();
create trigger resources_audit after insert or update or delete on public.resources
  for each row execute function public.audit_row_change();
create trigger content_reports_audit after update on public.content_reports
  for each row execute function public.audit_row_change();
create trigger platform_settings_audit after insert or update or delete on public.platform_settings
  for each row execute function public.audit_row_change();
create trigger profiles_privileged_audit after update of role, is_active on public.profiles
  for each row
  when (old.role is distinct from new.role or old.is_active is distinct from new.is_active)
  execute function public.audit_row_change();

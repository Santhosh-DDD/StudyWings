-- StudyWings — 0002 RLS and grants
-- Least privilege: table grants are reset, then re-granted per table/column.
-- RLS restricts rows; column grants restrict which fields API roles may write.
-- service_role bypasses RLS and keeps its default privileges.

-- ---------------------------------------------------------------------------
-- Enable RLS on every table in public
-- ---------------------------------------------------------------------------
alter table public.profiles                  enable row level security;
alter table public.contributor_requests      enable row level security;
alter table public.departments               enable row level security;
alter table public.regulations               enable row level security;
alter table public.semesters                 enable row level security;
alter table public.subjects                  enable row level security;
alter table public.units                     enable row level security;
alter table public.unit_topics               enable row level security;
alter table public.resource_submissions      enable row level security;
alter table public.resources                 enable row level security;
alter table public.practice_generation_cache enable row level security;
alter table public.practice_questions        enable row level security;
alter table public.ai_usage_logs             enable row level security;
alter table public.bookmarks                 enable row level security;
alter table public.recently_viewed           enable row level security;
alter table public.content_reports           enable row level security;
alter table public.admin_audit_logs          enable row level security;
alter table public.platform_settings         enable row level security;

-- ---------------------------------------------------------------------------
-- Reset table privileges for API roles
-- ---------------------------------------------------------------------------
revoke all on
  public.profiles, public.contributor_requests,
  public.departments, public.regulations, public.semesters,
  public.subjects, public.units, public.unit_topics,
  public.resource_submissions, public.resources,
  public.practice_generation_cache, public.practice_questions, public.ai_usage_logs,
  public.bookmarks, public.recently_viewed, public.content_reports,
  public.admin_audit_logs, public.platform_settings
from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Function privileges
-- ---------------------------------------------------------------------------
revoke execute on function public.log_admin_action(text, text, uuid, jsonb, jsonb)
  from public, anon, authenticated;
revoke execute on function public.review_contributor_request(uuid, boolean, text)
  from public, anon;
grant execute on function public.review_contributor_request(uuid, boolean, text)
  to authenticated;
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.is_contributor() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- profiles: own row (read + full_name only); admins read all.
-- role / is_active only via trusted admin functions.
-- ---------------------------------------------------------------------------
grant select on public.profiles to authenticated;
grant update (full_name) on public.profiles to authenticated;

create policy "profiles: read own" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));

create policy "profiles: admin read all" on public.profiles
  for select to authenticated
  using ((select public.is_admin()));

create policy "profiles: update own" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- contributor_requests: users create/read their own; admins read all.
-- Review only via review_contributor_request().
-- ---------------------------------------------------------------------------
grant select on public.contributor_requests to authenticated;
grant insert (user_id, message) on public.contributor_requests to authenticated;

create policy "contributor_requests: read own" on public.contributor_requests
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "contributor_requests: admin read all" on public.contributor_requests
  for select to authenticated
  using ((select public.is_admin()));

create policy "contributor_requests: students request for self" on public.contributor_requests
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and status = 'pending'
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'student' and p.is_active
    )
  );

-- ---------------------------------------------------------------------------
-- Academic catalog: public read; admin write (audited by triggers).
-- ---------------------------------------------------------------------------
grant select on public.departments, public.regulations, public.semesters,
                public.subjects, public.units, public.unit_topics
  to anon, authenticated;
grant insert, update, delete on public.departments, public.regulations, public.semesters,
                                public.subjects, public.units, public.unit_topics
  to authenticated;

create policy "departments: public read" on public.departments
  for select to anon, authenticated using (true);
create policy "departments: admin insert" on public.departments
  for insert to authenticated with check ((select public.is_admin()));
create policy "departments: admin update" on public.departments
  for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "departments: admin delete" on public.departments
  for delete to authenticated using ((select public.is_admin()));

create policy "regulations: public read" on public.regulations
  for select to anon, authenticated using (true);
create policy "regulations: admin insert" on public.regulations
  for insert to authenticated with check ((select public.is_admin()));
create policy "regulations: admin update" on public.regulations
  for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "regulations: admin delete" on public.regulations
  for delete to authenticated using ((select public.is_admin()));

create policy "semesters: public read" on public.semesters
  for select to anon, authenticated using (true);
create policy "semesters: admin insert" on public.semesters
  for insert to authenticated with check ((select public.is_admin()));
create policy "semesters: admin update" on public.semesters
  for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "semesters: admin delete" on public.semesters
  for delete to authenticated using ((select public.is_admin()));

create policy "subjects: public read" on public.subjects
  for select to anon, authenticated using (true);
create policy "subjects: admin insert" on public.subjects
  for insert to authenticated with check ((select public.is_admin()));
create policy "subjects: admin update" on public.subjects
  for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "subjects: admin delete" on public.subjects
  for delete to authenticated using ((select public.is_admin()));

create policy "units: public read" on public.units
  for select to anon, authenticated using (true);
create policy "units: admin insert" on public.units
  for insert to authenticated with check ((select public.is_admin()));
create policy "units: admin update" on public.units
  for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "units: admin delete" on public.units
  for delete to authenticated using ((select public.is_admin()));

create policy "unit_topics: public read" on public.unit_topics
  for select to anon, authenticated using (true);
create policy "unit_topics: admin insert" on public.unit_topics
  for insert to authenticated with check ((select public.is_admin()));
create policy "unit_topics: admin update" on public.unit_topics
  for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "unit_topics: admin delete" on public.unit_topics
  for delete to authenticated using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- resources: everyone reads non-deleted rows; admins read all and may edit
-- metadata / soft-delete. No API insert (approval workflow) and no hard delete.
-- ---------------------------------------------------------------------------
grant select on public.resources to anon, authenticated;
grant update (title, description, resource_type, subject_id, unit_id,
              allow_download, deleted_at, deleted_by)
  on public.resources to authenticated;

create policy "resources: read published" on public.resources
  for select to anon, authenticated
  using (deleted_at is null);

create policy "resources: admin read all" on public.resources
  for select to authenticated
  using ((select public.is_admin()));

create policy "resources: admin update" on public.resources
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- resource_submissions: approved contributors manage only their own rows;
-- admins read all. Approve/reject via trusted functions (Session 8).
-- ---------------------------------------------------------------------------
grant select on public.resource_submissions to authenticated;
grant insert (contributor_id, subject_id, unit_id, resource_type, title, description,
              storage_path, file_size_bytes, mime_type, file_sha256)
  on public.resource_submissions to authenticated;
grant update (subject_id, unit_id, resource_type, title, description,
              storage_path, file_size_bytes, mime_type, file_sha256)
  on public.resource_submissions to authenticated;

create policy "submissions: read own" on public.resource_submissions
  for select to authenticated
  using (contributor_id = (select auth.uid()));

create policy "submissions: admin read all" on public.resource_submissions
  for select to authenticated
  using ((select public.is_admin()));

create policy "submissions: contributors insert own" on public.resource_submissions
  for insert to authenticated
  with check (
    contributor_id = (select auth.uid())
    and status = 'pending'
    and (select public.is_contributor())
  );

create policy "submissions: contributors edit own unreviewed" on public.resource_submissions
  for update to authenticated
  using (
    contributor_id = (select auth.uid())
    and status in ('pending', 'rejected')
    and (select public.is_contributor())
  )
  with check (
    contributor_id = (select auth.uid())
    and status = 'pending'
  );

-- ---------------------------------------------------------------------------
-- AI practice
-- ---------------------------------------------------------------------------
-- cache: Edge Function (service_role) only — no API grants or policies.

grant select on public.practice_questions to authenticated;
create policy "practice_questions: authenticated read" on public.practice_questions
  for select to authenticated using (true);

grant select on public.ai_usage_logs to authenticated;
create policy "ai_usage_logs: admin read" on public.ai_usage_logs
  for select to authenticated using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- bookmarks: owner only
-- ---------------------------------------------------------------------------
grant select, delete on public.bookmarks to authenticated;
grant insert (user_id, target_type, subject_id, resource_id, practice_question_id)
  on public.bookmarks to authenticated;

create policy "bookmarks: read own" on public.bookmarks
  for select to authenticated using (user_id = (select auth.uid()));
create policy "bookmarks: insert own" on public.bookmarks
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "bookmarks: delete own" on public.bookmarks
  for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- recently_viewed: owner only (upsert needs insert + update)
-- ---------------------------------------------------------------------------
grant select, delete on public.recently_viewed to authenticated;
grant insert (user_id, resource_id, viewed_at) on public.recently_viewed to authenticated;
grant update (user_id, resource_id, viewed_at) on public.recently_viewed to authenticated;

create policy "recently_viewed: read own" on public.recently_viewed
  for select to authenticated using (user_id = (select auth.uid()));
create policy "recently_viewed: insert own" on public.recently_viewed
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "recently_viewed: update own" on public.recently_viewed
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "recently_viewed: delete own" on public.recently_viewed
  for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- content_reports: users file/read their own; admins read all and resolve.
-- resolved_by / resolved_at are set by trigger; changes are audited.
-- ---------------------------------------------------------------------------
grant select on public.content_reports to authenticated;
grant insert (reporter_id, target_type, resource_id, subject_id, practice_question_id,
              reason, details)
  on public.content_reports to authenticated;
grant update (status, admin_note) on public.content_reports to authenticated;

create policy "content_reports: read own" on public.content_reports
  for select to authenticated using (reporter_id = (select auth.uid()));
create policy "content_reports: admin read all" on public.content_reports
  for select to authenticated using ((select public.is_admin()));
create policy "content_reports: insert own" on public.content_reports
  for insert to authenticated
  with check (reporter_id = (select auth.uid()) and status = 'open');
create policy "content_reports: admin update" on public.content_reports
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- admin_audit_logs: admin read only; written only by SECURITY DEFINER code.
-- ---------------------------------------------------------------------------
grant select on public.admin_audit_logs to authenticated;
create policy "admin_audit_logs: admin read" on public.admin_audit_logs
  for select to authenticated using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- platform_settings: signed-in users read (no secrets stored here);
-- admins update values. Changes are audited.
-- ---------------------------------------------------------------------------
grant select on public.platform_settings to authenticated;
grant update (value) on public.platform_settings to authenticated;

create policy "platform_settings: authenticated read" on public.platform_settings
  for select to authenticated using (true);
create policy "platform_settings: admin update" on public.platform_settings
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

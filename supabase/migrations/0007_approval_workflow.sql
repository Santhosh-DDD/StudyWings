-- StudyWings — 0007 approval workflow
-- Approval publishes by referencing the contributor's uploaded object (no
-- Storage copy/move), so approve is a single database transaction: either the
-- resource row AND the approved status are written, or nothing is.
-- Storage RLS (0003) already prevents contributors from deleting/replacing an
-- object once a resource references it.

-- ---------------------------------------------------------------------------
-- approve_submission
-- ---------------------------------------------------------------------------
create or replace function public.approve_submission(
  p_submission_id uuid,
  p_allow_download boolean default true
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.resource_submissions;
  v_meta jsonb;
  v_resource uuid;
  v_allow boolean := coalesce(p_allow_download, true);
begin
  if not public.is_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  select * into s from public.resource_submissions where id = p_submission_id for update;
  if not found then
    raise exception 'submission not found' using errcode = 'P0002', hint = 'not_found';
  end if;
  if s.status <> 'pending' then
    raise exception 'submission is no longer pending' using errcode = 'P0001', hint = 'not_pending';
  end if;

  -- Re-verify the stored file right before publishing.
  select o.metadata into v_meta
    from storage.objects o
   where o.bucket_id = 'resources' and o.name = s.storage_path;
  if not found then
    raise exception 'the uploaded file is missing' using errcode = 'P0001', hint = 'file_missing';
  end if;
  if coalesce(v_meta ->> 'mimetype', '') <> 'application/pdf'
     or (v_meta ->> 'size') is null
     or (v_meta ->> 'size')::bigint <> s.file_size_bytes then
    raise exception 'the uploaded file does not match the submission' using errcode = 'P0001', hint = 'file_invalid';
  end if;

  insert into public.resources (
    submission_id, subject_id, unit_id, resource_type, title, description,
    storage_path, file_size_bytes, allow_download, uploaded_by, approved_by
  ) values (
    s.id, s.subject_id, s.unit_id, s.resource_type, s.title, s.description,
    s.storage_path, s.file_size_bytes, v_allow, s.contributor_id, auth.uid()
  )
  returning id into v_resource;

  update public.resource_submissions
     set status = 'approved', rejection_reason = null, reviewed_by = auth.uid(), reviewed_at = now()
   where id = s.id;

  perform public.log_admin_action(
    'submission.approve',
    'resource_submissions',
    s.id,
    to_jsonb(s),
    jsonb_build_object('status', 'approved', 'resource_id', v_resource, 'allow_download', v_allow)
  );

  return v_resource;
end;
$$;

-- ---------------------------------------------------------------------------
-- reject_submission (reason required; file kept so the contributor can fix
-- and resubmit)
-- ---------------------------------------------------------------------------
create or replace function public.reject_submission(p_submission_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.resource_submissions;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  if not public.is_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if char_length(v_reason) = 0 then
    raise exception 'a rejection reason is required' using errcode = '22023', hint = 'reason_required';
  end if;
  if char_length(v_reason) > 1000 then
    raise exception 'the rejection reason is too long' using errcode = '22023', hint = 'reason_too_long';
  end if;

  select * into s from public.resource_submissions where id = p_submission_id for update;
  if not found then
    raise exception 'submission not found' using errcode = 'P0002', hint = 'not_found';
  end if;
  if s.status <> 'pending' then
    raise exception 'submission is no longer pending' using errcode = 'P0001', hint = 'not_pending';
  end if;

  update public.resource_submissions
     set status = 'rejected', rejection_reason = v_reason, reviewed_by = auth.uid(), reviewed_at = now()
   where id = s.id;

  perform public.log_admin_action(
    'submission.reject',
    'resource_submissions',
    s.id,
    to_jsonb(s),
    jsonb_build_object('status', 'rejected', 'rejection_reason', v_reason)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- storage_reconciliation_report (admin-only, read-only)
--  * resource_file_missing   : live resource whose object is gone
--  * submission_file_missing : pending/rejected submission whose object is gone
--  * orphaned_file           : object referenced by nothing (older than 1 hour,
--                              so in-flight uploads are not reported)
-- ---------------------------------------------------------------------------
create or replace function public.storage_reconciliation_report()
returns table (kind text, ref_id uuid, storage_path text, detail text, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  return query
  (
    select 'resource_file_missing'::text, r.id, r.storage_path, r.title::text, r.published_at
      from public.resources r
     where r.deleted_at is null
       and not exists (select 1 from storage.objects o where o.bucket_id = 'resources' and o.name = r.storage_path)
     limit 100
  )
  union all
  (
    select 'submission_file_missing'::text, s.id, s.storage_path, s.title::text, s.submitted_at
      from public.resource_submissions s
     where s.status in ('pending', 'rejected')
       and not exists (select 1 from storage.objects o where o.bucket_id = 'resources' and o.name = s.storage_path)
     limit 100
  )
  union all
  (
    select 'orphaned_file'::text, o.id, o.name, coalesce(o.metadata ->> 'size', '?') || ' bytes', o.created_at
      from storage.objects o
     where o.bucket_id = 'resources'
       and o.created_at < now() - interval '1 hour'
       and not exists (select 1 from public.resources r where r.storage_path = o.name)
       and not exists (select 1 from public.resource_submissions s where s.storage_path = o.name)
     limit 100
  );
end;
$$;

revoke execute on function public.approve_submission(uuid, boolean) from public, anon;
revoke execute on function public.reject_submission(uuid, text) from public, anon;
revoke execute on function public.storage_reconciliation_report() from public, anon;
grant execute on function public.approve_submission(uuid, boolean) to authenticated;
grant execute on function public.reject_submission(uuid, text) to authenticated;
grant execute on function public.storage_reconciliation_report() to authenticated;

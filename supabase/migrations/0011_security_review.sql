-- StudyWings — 0011 security review fixes (Session 16)
--
-- Approval must publish exactly what the admin reviewed.
-- 1) Contributors can no longer overwrite an uploaded object in place. The app
--    never does this (replacements are uploaded to a new path and the
--    submission row is updated), so the policy only enabled a silent file swap
--    while a submission is under review.
-- 2) approve_submission now requires the submission's updated_at as seen by
--    the admin. Any change to the row after it was loaded for review (new file
--    path, size, title, subject, unit, type...) bumps updated_at, so approval
--    fails and the admin must reload and review again.

drop policy if exists "resources bucket: owner updates unpublished" on storage.objects;

drop function if exists public.approve_submission(uuid, boolean);

create or replace function public.approve_submission(
  p_submission_id uuid,
  p_expected_updated_at timestamptz,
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
  if p_expected_updated_at is null then
    raise exception 'the reviewed version is required' using errcode = '22004', hint = 'submission_changed';
  end if;

  select * into s from public.resource_submissions where id = p_submission_id for update;
  if not found then
    raise exception 'submission not found' using errcode = 'P0002', hint = 'not_found';
  end if;
  if s.status <> 'pending' then
    raise exception 'submission is no longer pending' using errcode = 'P0001', hint = 'not_pending';
  end if;
  if s.updated_at is distinct from p_expected_updated_at then
    raise exception 'submission changed since it was reviewed' using errcode = 'P0001', hint = 'submission_changed';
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

revoke execute on function public.approve_submission(uuid, timestamptz, boolean) from public, anon;
grant execute on function public.approve_submission(uuid, timestamptz, boolean) to authenticated;

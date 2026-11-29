-- StudyWings — 0006 trusted submission file checks
-- A submission row may only reference a file that really exists in the
-- private `resources` bucket, was uploaded by the same contributor, is a PDF
-- and has exactly the declared size. Client-side checks are UX only; this runs
-- in the database for every insert and for updates that change the file.
-- (Bucket limits from 0003 already reject non-PDF content types and >20 MB.)

create or replace function public.validate_submission_file()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner text;
  v_meta jsonb;
begin
  if tg_op = 'UPDATE'
     and new.storage_path is not distinct from old.storage_path
     and new.file_size_bytes is not distinct from old.file_size_bytes
     and new.mime_type is not distinct from old.mime_type then
    return new;
  end if;

  select o.owner_id, o.metadata
    into v_owner, v_meta
    from storage.objects o
   where o.bucket_id = 'resources' and o.name = new.storage_path;

  if not found then
    raise exception 'uploaded file not found' using errcode = '23514', hint = 'file_missing';
  end if;
  if v_owner is distinct from new.contributor_id::text then
    raise exception 'uploaded file belongs to another user' using errcode = '23514', hint = 'file_owner';
  end if;
  if coalesce(v_meta ->> 'mimetype', '') <> 'application/pdf' then
    raise exception 'uploaded file is not a PDF' using errcode = '23514', hint = 'file_type';
  end if;
  if (v_meta ->> 'size') is null or (v_meta ->> 'size')::bigint <> new.file_size_bytes then
    raise exception 'uploaded file size does not match' using errcode = '23514', hint = 'file_size';
  end if;

  return new;
end;
$$;

revoke execute on function public.validate_submission_file() from public, anon, authenticated;

drop trigger if exists resource_submissions_validate_file on public.resource_submissions;
create trigger resource_submissions_validate_file
  before insert or update on public.resource_submissions
  for each row execute function public.validate_submission_file();

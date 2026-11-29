-- StudyWings — 0003 storage
-- Private `resources` bucket, PDF only, 20 MB.
-- Object layout: pending/{contributor_uid}/{file}.pdf
-- Approval publishes by referencing the same object from public.resources
-- (no copy/move), so approval stays a single database transaction.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('resources', 'resources', false, 20971520, array['application/pdf'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Upload: approved contributors, only into their own pending folder, .pdf only,
-- exactly one level below pending/{uid}/.
create policy "resources bucket: contributors upload own pending"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'resources'
    and array_length(storage.foldername(name), 1) = 2
    and (storage.foldername(name))[1] = 'pending'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and lower(storage.extension(name)) = 'pdf'
    and (select public.is_contributor())
  );

-- Read (required to create signed URLs):
--  * owner reads own pending folder
--  * admins read everything in the bucket
--  * any signed-in user reads an object referenced by a non-deleted resource
create policy "resources bucket: owner reads own folder"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'resources'
    and (storage.foldername(name))[1] = 'pending'
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );

create policy "resources bucket: admin read"
  on storage.objects for select to authenticated
  using (bucket_id = 'resources' and (select public.is_admin()));

create policy "resources bucket: read published"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'resources'
    and exists (
      select 1 from public.resources r
      where r.storage_path = objects.name and r.deleted_at is null
    )
  );

-- Replace / delete: owner only while the object is not published.
create policy "resources bucket: owner updates unpublished"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'resources'
    and (storage.foldername(name))[1] = 'pending'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and not exists (select 1 from public.resources r where r.storage_path = objects.name)
  )
  with check (
    bucket_id = 'resources'
    and array_length(storage.foldername(name), 1) = 2
    and (storage.foldername(name))[1] = 'pending'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and lower(storage.extension(name)) = 'pdf'
    and (select public.is_contributor())
  );

create policy "resources bucket: owner deletes unpublished"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'resources'
    and (storage.foldername(name))[1] = 'pending'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and not exists (select 1 from public.resources r where r.storage_path = objects.name)
  );

-- Admins may delete objects that no live resource depends on
-- (orphan clean-up, rejected uploads, soft-deleted resources).
create policy "resources bucket: admin deletes unreferenced"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'resources'
    and (select public.is_admin())
    and not exists (
      select 1 from public.resources r
      where r.storage_path = objects.name and r.deleted_at is null
    )
  );

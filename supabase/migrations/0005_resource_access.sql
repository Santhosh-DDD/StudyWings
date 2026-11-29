-- StudyWings — 0005 resource access
-- 1) Published files are no longer readable directly by every signed-in user.
--    Students get short-lived signed URLs only from the `resource-access`
--    Edge Function, which checks the resource is published, the account is
--    active, and allow_download before signing a download URL.
--    Owner (own pending folder) and admin read policies from 0003 remain.
drop policy if exists "resources bucket: read published" on storage.objects;

-- 2) Record a resource view for the current user and keep only the latest 20.
create or replace function public.record_resource_view(p_resource_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = v_uid and is_active) then
    raise exception 'account inactive' using errcode = '42501';
  end if;
  if not exists (select 1 from public.resources where id = p_resource_id and deleted_at is null) then
    raise exception 'resource not found' using errcode = 'P0002';
  end if;

  insert into public.recently_viewed (user_id, resource_id, viewed_at)
  values (v_uid, p_resource_id, now())
  on conflict (user_id, resource_id) do update set viewed_at = excluded.viewed_at;

  delete from public.recently_viewed rv
   where rv.user_id = v_uid
     and rv.resource_id in (
       select resource_id from public.recently_viewed
        where user_id = v_uid
        order by viewed_at desc
        offset 20
     );
end;
$$;

revoke execute on function public.record_resource_view(uuid) from public, anon;
grant execute on function public.record_resource_view(uuid) to authenticated;

-- StudyWings — 0004 admin catalog helpers
-- Atomic, admin-only reordering of unit topics. Catalog create/update/delete
-- are already audited by the row-level audit triggers from 0001.

create or replace function public.reorder_unit_topics(p_unit_id uuid, p_ordered_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_len int := coalesce(array_length(p_ordered_ids, 1), 0);
  v_total int;
  v_matched int;
begin
  if not public.is_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if v_len = 0 then
    raise exception 'ordered topic ids are required' using errcode = '22023';
  end if;
  if (select count(distinct x) from unnest(p_ordered_ids) as x) <> v_len then
    raise exception 'ordered topic ids contain duplicates' using errcode = '22023';
  end if;

  -- lock the unit's topics for the duration of the transaction
  perform 1 from public.unit_topics where unit_id = p_unit_id for update;

  select count(*) into v_total from public.unit_topics where unit_id = p_unit_id;
  select count(*) into v_matched from public.unit_topics
   where unit_id = p_unit_id and id = any (p_ordered_ids);
  if v_matched <> v_total or v_matched <> v_len then
    raise exception 'ordered ids must list every topic of the unit exactly once' using errcode = '22023';
  end if;

  -- unit_topics_unit_position_key is DEFERRABLE INITIALLY DEFERRED,
  -- so positions may collide mid-statement and are checked at commit.
  update public.unit_topics t
     set position = o.ord::smallint
    from unnest(p_ordered_ids) with ordinality as o (id, ord)
   where t.id = o.id
     and t.unit_id = p_unit_id
     and t.position is distinct from o.ord::smallint;
end;
$$;

revoke execute on function public.reorder_unit_topics(uuid, uuid[]) from public, anon;
grant execute on function public.reorder_unit_topics(uuid, uuid[]) to authenticated;

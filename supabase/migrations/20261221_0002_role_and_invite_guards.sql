-- 2026-12-21 · PVM audit batch 2
--
-- Two checks that were only in the browser are moved to the database.
--
-- 1. Role permissions live in a `governance_roles` document, and the client
--    evaluates them to decide who may approve money. Any member with write
--    access could therefore edit a role and grant themselves approval rights —
--    privilege escalation through ordinary data, with no server check in the way.
-- 2. An invitation carrying a role id the company does not have created an
--    account that could sign in and do nothing. The screen checked; the edge
--    function that actually creates the account did not, and the function is not
--    in this repository. The guard below is written but deliberately not
--    enabled: see the note at the bottom. The gap stays open until the role
--    catalogue's location is confirmed.

begin;

-- ── 1 ── only the company's own administrators may change a role ───────────
create or replace function public.role_document_guard() returns trigger
language plpgsql security definer set search_path to 'public' as $function$
declare
  v_uid uuid := auth.uid();
  v_m public.members;
begin
  if coalesce(old.collection, new.collection) <> 'governance_roles' then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  -- The service role (the edge functions) has no auth.uid(); it is the only
  -- writer that may act without a membership, and it is not reachable from a
  -- browser.
  if v_uid is null then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  select * into v_m from public.members where id = v_uid and status = 'active';
  if v_m.id is null then raise exception 'NOT_MEMBER'; end if;
  if not v_m.can_write then raise exception 'READ_ONLY_MEMBER'; end if;
  if not (v_m.is_owner or v_m.role in ('tenant-owner', 'tenant-admin')) then
    raise exception 'ROLE_CHANGE_REQUIRES_ADMIN';
  end if;
  if v_m.tenant_id is distinct from coalesce(new.tenant_id, old.tenant_id) then
    raise exception 'WRONG_TENANT';
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$function$;

drop trigger if exists role_document_guard on public.records;
create trigger role_document_guard
  before insert or update or delete on public.records
  for each row execute function public.role_document_guard();

-- ── 2 ── an invitation may only name roles this company has ────────────────
create or replace function public.invitation_role_guard() returns trigger
language plpgsql security definer set search_path to 'public' as $function$
declare
  v_roles jsonb;
  v_rid text;
  v_known int;
begin
  if coalesce(new.collection, old.collection) <> 'membership_invitations' then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op = 'DELETE' then return old; end if;

  v_roles := coalesce(new.data->'data'->'roleIds', new.data->'data'->'role_ids', '[]'::jsonb);
  if jsonb_typeof(v_roles) <> 'array' or jsonb_array_length(v_roles) = 0 then
    return new;
  end if;

  for v_rid in select jsonb_array_elements_text(v_roles) loop
    select count(*) into v_known
      from public.records r
     where r.collection = 'governance_roles'
       and r.tenant_id = new.tenant_id
       and coalesce(r.data->'data'->>'id', r.doc_id) = v_rid;
    if v_known = 0 then
      raise exception 'UNKNOWN_ROLE:%', v_rid;
    end if;
  end loop;

  return new;
end;
$function$;

-- NOT ENABLED. The check assumes the company's roles are documents in
-- `records` with collection 'governance_roles'. That could not be confirmed
-- against the live project: a guard that refuses an invitation because it cannot
-- find the catalogue would break invitations for everyone, which is worse than
-- the gap it closes. The function stays defined and unreferenced; enable the
-- trigger only after the role catalogue is confirmed in the same table.
--
--   create trigger invitation_role_guard
--     before insert or update on public.records
--     for each row execute function public.invitation_role_guard();

drop trigger if exists invitation_role_guard on public.records;

commit;

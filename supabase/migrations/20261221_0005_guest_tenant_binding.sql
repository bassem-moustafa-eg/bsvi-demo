-- 2026-12-21 · a guest session is bound to the company whose link minted it
--
-- The guest-link function minted every link's session for one shared identity,
-- so the database could only ask "does any company have a live link?" — and with
-- two live links, a session from one company read both.
--
-- The function now mints one identity per link (`guest+<link_id>@pvm.demo`) with
-- the company in app_metadata, which a session cannot change. These policies read
-- that claim: a session with a company reads only that company, and still only
-- while its link is live. Sessions minted before the change carry no claim and
-- keep the older, wider rule until they expire.

begin;

create or replace function public.is_share_guest() returns boolean
language sql stable security definer set search_path to 'public' as $function$
  select exists (
    select 1 from auth.users u
     where u.id = auth.uid()
       and (
         lower(u.email) = 'guest.viewer@pvm.demo'
         or coalesce(u.raw_app_meta_data->>'guest', '') = 'true'
         or coalesce(u.raw_user_meta_data->>'guest', '') = 'true'
       )
  )
$function$;

create or replace function public.share_guest_tenant() returns text
language sql stable security definer set search_path to 'public' as $function$
  select nullif(u.raw_app_meta_data->>'tenant_id', '') from auth.users u where u.id = auth.uid()
$function$;

drop policy if exists guest_link_read on public.records;
create policy guest_link_read on public.records
  for select to authenticated
  using (
    public.is_share_guest()
    and public.tenant_has_live_link(records.tenant_id)
    and (public.share_guest_tenant() is null or public.share_guest_tenant() = records.tenant_id)
    and public.share_guest_collection(records.collection)
  );

drop policy if exists guest_link_live on public.records;
create policy guest_link_live on public.records
  as restrictive for select to authenticated
  using (
    case
      when public.is_share_guest() then
        (public.share_guest_tenant() is null or public.share_guest_tenant() = records.tenant_id)
        and public.tenant_has_live_link(records.tenant_id)
      else true
    end
  );

commit;

-- 2026-12-21 · investor share links: what a guest session may read
--
-- Proven by test on the live project, not inferred:
--
--  * `guest-link` mints a session for the auth user guest.viewer@pvm.demo.
--    That user has no `members` row at all, so `records_read` (which requires
--    one) grants nothing: a visitor holding a valid, live investor link reads
--    ZERO records. The feature was empty, not narrow.
--  * Revocation and expiry ARE refused at mint time by the function
--    (LINK_REVOKED, LINK_EXPIRED), including a revoked link that has not yet
--    expired. The earlier report that revocation was only consulted on the
--    expiry path is not what the function does today.
--  * The real gap is the read path: a session issued BEFORE revocation kept
--    reading, because the only thing that could have stopped it — the
--    restrictive `guest_link_live` policy — compared the live link with the
--    member's tenant, and this session has no member.
--
-- So the read path is decided here, by the link's own tenant, evaluated on every
-- query: revoke a link and the next read returns nothing, including for sessions
-- already issued.
--
-- An investor link shows business data. Identity, security and governance
-- records are excluded by name, so a link cannot expose who works where, what
-- they are paid, the audit trail or the access exceptions.

begin;

-- The share-guest identity is fixed by the edge function, which is not in this
-- repository, so it is named here in one place.
create or replace function public.is_share_guest() returns boolean
language sql stable security definer set search_path to 'public' as $function$
  select exists (
    select 1 from auth.users u
     where u.id = auth.uid() and lower(u.email) = 'guest.viewer@pvm.demo'
  )
$function$;

create or replace function public.tenant_has_live_link(p_tenant text) returns boolean
language sql stable security definer set search_path to 'public' as $function$
  select exists (
    select 1 from public.guest_links g
     where not g.revoked and g.expires_at > now() and g.tenant_id = p_tenant
  )
$function$;

-- Collections an investor link never shows.
create or replace function public.share_guest_collection(p_collection text) returns boolean
language sql immutable as $function$
  select p_collection <> all (array[
    'audit_events', 'membership_invitations', 'governance_users', 'governance_roles',
    'permission_exceptions', 'support_grants', 'platform_staff', 'ai_usage',
    'copilot_conversations', 'copilot_ledger', 'finance_settings', 'attestation_keys'
  ])
$function$;

-- Reads for a share guest: only the company whose link is live and unexpired,
-- and only its business collections.
drop policy if exists guest_link_read on public.records;
create policy guest_link_read on public.records
  for select to authenticated
  using (
    public.is_share_guest()
    and public.tenant_has_live_link(records.tenant_id)
    and public.share_guest_collection(records.collection)
  );

-- The restrictive policy decides the ceiling for every guest session. A share
-- guest gets the tenant of the live link; a member with the viewer role gets
-- their own tenant's link, as before; everyone else is unaffected.
drop policy if exists guest_link_live on public.records;
create policy guest_link_live on public.records
  as restrictive for select to authenticated
  using (
    case
      when public.is_share_guest() then public.tenant_has_live_link(records.tenant_id)
      when public.is_guest_viewer() then public.has_live_guest_link()
      else true
    end
  );

-- The company's own name, so the link's header can say whose figures these are.
drop policy if exists guest_link_read_tenants on public.tenants;
create policy guest_link_read_tenants on public.tenants
  for select to authenticated
  using (public.is_share_guest() and public.tenant_has_live_link(tenants.id));

commit;

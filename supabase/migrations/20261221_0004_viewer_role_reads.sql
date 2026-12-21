-- 2026-12-21 · a viewer-role member reads their own company on their own account
--
-- The restrictive policy tied every viewer to a live share link, so an account
-- holding the viewer role read nothing at all unless somebody happened to have a
-- link open — which makes the role useless. A role is the account's authority;
-- a link is a visitor's. The link requirement now applies only to a session that
-- is a share guest (the identity the guest-link function mints).
--
-- Both keep the same exclusions: an investor, whether signed in as a viewer or
-- holding a link, sees business data and never the audit trail, the people, the
-- roles, the access exceptions or the AI transcripts.

begin;

drop policy if exists guest_link_live on public.records;
create policy guest_link_live on public.records
  as restrictive for select to authenticated
  using (
    case
      when public.is_share_guest() then public.tenant_has_live_link(records.tenant_id)
      else true
    end
  );

drop policy if exists business_only_for_viewers on public.records;
create policy business_only_for_viewers on public.records
  as restrictive for select to authenticated
  using (
    case
      when public.is_share_guest() or public.is_guest_viewer()
        then public.share_guest_collection(records.collection)
      else true
    end
  );

commit;

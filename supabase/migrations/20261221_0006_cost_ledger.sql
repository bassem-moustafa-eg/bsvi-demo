-- 2026-12-21 · PVM cost intelligence, stage 1: the database side
--
-- What was wrong before this file: the approval state machine, the segregation
-- of duties checks, the reversal document and the audit row all lived in
-- finance_transition_core, which only ever looked at collection
-- 'financial_entries'. A cost-ledger entry could therefore be written and
-- approved by the client with no server check at all, which is exactly the hole
-- the December audit closed for the main ledger.
--
-- What this does, additively:
--   1. finance_transition_core takes the collection it guards (default: the
--      ledger it always guarded), so both ledgers run the same state machine.
--   2. expense_transition() exposes it for 'expense_transactions'.
--   3. The three-argument overload is retired, because a defaulted parameter
--      made every three-argument call ambiguous and broke the live approval
--      flow until it was dropped (found and fixed during the same session).
--   4. Indexes for the reads the cost screens make: one period of one tenant.
--
-- Nothing is dropped, no row is rewritten, and every existing caller of
-- finance_transition keeps its exact behaviour.

begin;

-- ── 1 ── the same state machine, for whichever ledger calls it ────────────
create or replace function public.finance_transition_core(p_id text, p_action text, p_reason text default null, p_collection text default 'financial_entries')
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare
  v_uid uuid := auth.uid();
  v_row public.records;
  v_m public.members;
  v_doc jsonb;
  v_orig jsonb;
  v_status text;
  v_next text;
  v_author uuid;
  v_submitter uuid;
  v_reviewer uuid;
  v_now timestamptz := now();
  v_entry jsonb;
  v_rev_doc_id text;
  v_rev_row_id text;
begin
  if v_uid is null then raise exception 'NO_SESSION'; end if;

  select * into v_row from public.records
   where id = p_id and collection = p_collection for update;
  if v_row.id is null then raise exception 'ENTRY_NOT_FOUND'; end if;

  select * into v_m from public.members where id = v_uid and status = 'active';
  if v_m.id is null then raise exception 'NOT_MEMBER'; end if;
  if v_m.tenant_id is distinct from v_row.tenant_id then raise exception 'WRONG_TENANT'; end if;
  if not v_m.can_write then raise exception 'READ_ONLY_MEMBER'; end if;

  v_doc := coalesce(v_row.data->'data', '{}'::jsonb);
  v_orig := v_doc;
  v_status := coalesce(v_doc->>'status', 'draft');

  -- The draft author: the first person recorded on the document.
  -- `by` is written by the client from its own identity list and may not be a
  -- uuid, so only uuid-shaped values are considered; authorUid is stamped by
  -- the database itself on insert and is always the real account.
  v_author := coalesce(
    (select nullif(h->>'by','')::uuid from jsonb_array_elements(coalesce(v_doc->'history','[]'::jsonb)) h
      where h->>'action' in ('draft','submit')
        and coalesce(h->>'by','') ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-'
      order by coalesce(h->>'at','') asc limit 1),
    nullif(v_doc->>'authorUid', '')::uuid);

  -- The submitter: the most recent submit. This is the person the maker-checker
  -- wall is about, and it is what stops a submitter reviewing their own record.
  v_submitter := coalesce(
    (select nullif(h->>'by','')::uuid from jsonb_array_elements(coalesce(v_doc->'history','[]'::jsonb)) h
      where h->>'action' = 'submit'
        and coalesce(h->>'by','') ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-'
      order by coalesce(h->>'at','') desc limit 1),
    v_author);

  v_reviewer := coalesce(
    (select nullif(h->>'by','')::uuid from jsonb_array_elements(coalesce(v_doc->'history','[]'::jsonb)) h
      where h->>'action' in ('review','accept')
        and coalesce(h->>'by','') ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-'
      order by coalesce(h->>'at','') desc limit 1),
    nullif(v_doc->>'reviewerUid', '')::uuid);

  v_next := case p_action
    when 'submit'  then 'submitted'
    when 'review'  then 'pending_approval'
    when 'accept'  then 'pending_approval'
    when 'return'  then 'returned'
    when 'approve' then 'approved'
    when 'reject'  then 'rejected'
    when 'post'    then 'posted'
    when 'reverse' then 'reversed'
    when 'cancel'  then 'cancelled'
  end;
  if v_next is null then raise exception 'UNKNOWN_ACTION'; end if;

  if p_action = 'submit' then
    if v_status not in ('draft','returned') then raise exception 'WRONG_STATE:%', v_status; end if;
    if v_author is not null and v_author <> v_uid then raise exception 'ONLY_AUTHOR_CAN_SUBMIT'; end if;
  end if;

  if p_action = 'cancel' then
    if v_status not in ('draft','returned') then raise exception 'WRONG_STATE:%', v_status; end if;
    if v_author is not null and v_author <> v_uid then raise exception 'ONLY_AUTHOR_CAN_CANCEL'; end if;
  end if;

  if p_action in ('review','accept','return','reject') then
    if v_status not in ('submitted','pending_approval') then raise exception 'WRONG_STATE:%', v_status; end if;
    if v_submitter = v_uid then raise exception 'SELF_REVIEW_FORBIDDEN'; end if;
  end if;

  if p_action = 'approve' then
    if v_status <> 'pending_approval' then raise exception 'WRONG_STATE:%', v_status; end if;
    if v_submitter = v_uid then raise exception 'SELF_APPROVAL_FORBIDDEN'; end if;
    if v_reviewer = v_uid then raise exception 'REVIEWER_CANNOT_APPROVE'; end if;
  end if;

  if p_action = 'post' then
    if v_status <> 'approved' then raise exception 'WRONG_STATE:%', v_status; end if;
    if v_submitter = v_uid then raise exception 'SELF_POST_FORBIDDEN'; end if;
  end if;

  if p_action = 'reverse' then
    if v_status <> 'posted' then raise exception 'WRONG_STATE:%', v_status; end if;
    if v_submitter = v_uid then raise exception 'SELF_REVERSAL_FORBIDDEN'; end if;
  end if;

  if p_action in ('return','reject','reverse') and coalesce(btrim(p_reason),'') = '' then
    raise exception 'REASON_REQUIRED';
  end if;

  perform set_config('pvm.finance_rpc', 'on', true);

  v_entry := jsonb_build_object(
    'at', v_now, 'action', p_action, 'to', v_next, 'by', v_uid, 'byEmail', v_m.email,
    'reason', coalesce(nullif(btrim(p_reason), ''), ''));
  v_doc := jsonb_set(v_doc, '{status}', to_jsonb(v_next), true);
  v_doc := jsonb_set(v_doc, '{history}', coalesce(v_doc->'history', '[]'::jsonb) || jsonb_build_array(v_entry), true);
  v_doc := jsonb_set(v_doc, '{reason}', to_jsonb(coalesce(nullif(btrim(p_reason), ''), '')), true);

  if p_action in ('review','accept') then
    v_doc := v_doc || jsonb_build_object('reviewerUid', v_uid, 'reviewerEmail', v_m.email, 'reviewedAt', v_now);
  elsif p_action = 'approve' then
    v_doc := v_doc || jsonb_build_object('approverUid', v_uid, 'approverEmail', v_m.email, 'approvedAt', v_now);
  elsif p_action = 'reject' then
    v_doc := v_doc || jsonb_build_object('approverUid', v_uid, 'approverEmail', v_m.email, 'rejectedAt', v_now);
  elsif p_action = 'post' then
    v_doc := v_doc || jsonb_build_object('postedAt', v_now, 'postedBy', v_uid);
  elsif p_action = 'cancel' then
    v_doc := v_doc || jsonb_build_object('cancelledAt', v_now, 'cancelledBy', v_uid);
  elsif p_action = 'reverse' then
    v_doc := v_doc || jsonb_build_object('reversedAt', v_now, 'reversedBy', v_uid);
  end if;

  update public.records
     set data = jsonb_set(jsonb_set(v_row.data, '{data}', v_doc, true), '{updatedAt}', to_jsonb(v_now), true),
         updated_at = v_now
   where id = p_id;

  -- A reversal is a linked, separate document. The original keeps its own
  -- history and is never rewritten: it only gains the 'reversed' status.
  if p_action = 'reverse' then
    v_rev_doc_id := 'rev-' || coalesce(v_orig->>'id', v_row.doc_id) || '-' || extract(epoch from v_now)::bigint;
    if position(':' || v_row.tenant_id || ':' in v_row.id) > 0 then
      v_rev_row_id := v_row.collection || ':' || v_row.tenant_id || ':' || v_rev_doc_id;
    else
      v_rev_row_id := v_row.collection || ':' || v_rev_doc_id;
    end if;
    insert into public.records (id, collection, doc_id, tenant_id, branch_id, region_id, data, updated_at)
    values (
      v_rev_row_id, v_row.collection, v_rev_doc_id, v_row.tenant_id, v_row.branch_id, v_row.region_id,
      jsonb_build_object(
        'id', v_rev_doc_id,
        'data', (v_orig - 'history' - 'approvals') || jsonb_build_object(
          'id', v_rev_doc_id,
          'ref', coalesce(v_orig->>'ref','') || '-R',
          'status', 'posted',
          'reversalOf', coalesce(v_orig->>'id', v_row.doc_id),
          'reversalOfRef', coalesce(v_orig->>'ref',''),
          'reversalReason', coalesce(nullif(btrim(p_reason), ''), ''),
          'approvals', '[]'::jsonb,
          'history', jsonb_build_array(jsonb_build_object(
            'at', v_now, 'action', 'reversal', 'to', 'posted', 'by', v_uid, 'byEmail', v_m.email,
            'reason', coalesce(nullif(btrim(p_reason), ''), ''))),
          'createdAt', v_now, 'updatedAt', v_now, 'postedAt', v_now, 'version', 1
        )
      ),
      v_now);
  end if;

  insert into public.records (id, collection, doc_id, tenant_id, branch_id, region_id, data, updated_at)
  values (
    'audit_events:' || p_id || ':' || extract(epoch from v_now)::bigint || ':' || p_action,
    'audit_events', p_id || ':' || p_action, v_row.tenant_id, v_row.branch_id, v_row.region_id,
    jsonb_build_object('id', p_id || ':' || p_action, 'data', jsonb_build_object(
      'id', p_id || ':' || p_action,
      'action', 'finance.' || p_action,
      'resourceType', 'financial_entry',
      'resourceId', p_id,
      'detail', coalesce(nullif(btrim(p_reason), ''), v_status || ' -> ' || v_next),
      'fromStatus', v_status,
      'toStatus', v_next,
      'actor', v_uid,
      'actorEmail', v_m.email,
      'at', v_now)),
    v_now);

  return jsonb_build_object('ok', true, 'id', p_id, 'status', v_next, 'fromStatus', v_status);
end;
$function$;

-- ── 2 ── the old three-argument core is retired ──────────────────────────
--
-- Adding a parameter created a second overload, and Postgres then refused every
-- three-argument call as ambiguous: the live approval flow broke the moment
-- this file first ran. Found by calling finance_transition() from the SQL
-- editor and reading the error, not by assuming. The wrapper below now names
-- its ledger explicitly, and the old signature is gone.
alter function public.finance_transition_core(text, text, text) rename to finance_transition_core_v1;
drop function public.finance_transition_core_v1(text, text, text);

create or replace function public.finance_transition(p_id text, p_action text, p_reason text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
begin
  if p_action = 'approve' then return public.finance_approve_attested(p_id, p_reason); end if;
  return public.finance_transition_core(p_id, p_action, p_reason, 'financial_entries');
end;
$function$;

-- ── 3 ── the cost ledger's entry point ────────────────────────────────────
create or replace function public.expense_transition(p_id text, p_action text, p_reason text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
begin
  return public.finance_transition_core(p_id, p_action, p_reason, 'expense_transactions');
end;
$function$;

revoke all on function public.expense_transition(text, text, text) from public;
grant execute on function public.expense_transition(text, text, text) to authenticated;

-- ── 4 ── reads the cost screens make: one collection, one tenant, one period
create index if not exists records_cost_tenant_period_idx
  on public.records ((data->'data'->>'period'))
  where collection = 'expense_transactions';

create index if not exists records_cost_collection_tenant_idx
  on public.records (tenant_id, collection)
  where collection in ('expense_transactions', 'cost_centers', 'expense_categories',
                       'allocation_rules', 'allocation_runs', 'recurring_expenses',
                       'cost_budgets', 'tax_positions', 'profit_periods');

commit;

create temp table if not exists qa2 (step text, result text);
delete from qa2;
do $$
declare
  v_admin uuid := (select id from public.members where email = 'bassem.moustafa@pvm.demo');
  v_clerk uuid := (select id from public.members where email = 'ziad.hany@nilegrowth.demo');
  v_role record;
  v_rid text;
  v_doc jsonb;
begin
  select r.id as rid, coalesce(r.data->'data'->>'id', r.doc_id) as did, r.data as payload
    into v_role
    from public.records r
   where r.collection = 'governance_roles' and r.tenant_id = 'nile-growth'
   limit 1;
  insert into qa2 values ('a role to test with', v_role.did);

  -- a clerk with write access must not be able to edit a role
  perform set_config('request.jwt.claims', json_build_object('sub', v_clerk, 'role','authenticated')::text, true);
  begin
    update public.records set data = jsonb_set(data, '{data,note}', '"qa"'::jsonb, true) where id = v_role.rid;
    insert into qa2 values ('clerk edits a role', 'ALLOWED (defect)');
  exception when others then insert into qa2 values ('clerk edits a role', 'refused ' || sqlerrm);
  end;

  -- the owner may
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role','authenticated')::text, true);
  begin
    update public.records set data = jsonb_set(data, '{data,note}', '"qa"'::jsonb, true) where id = v_role.rid;
    insert into qa2 values ('owner edits a role', 'allowed');
  exception when others then insert into qa2 values ('owner edits a role', 'REFUSED ' || sqlerrm);
  end;

  -- an invitation naming a role that does not exist
  begin
    insert into public.records (id, collection, doc_id, tenant_id, data, updated_at)
    values ('membership_invitations:qa-bad', 'membership_invitations', 'qa-bad', 'nile-growth',
      jsonb_build_object('id','qa-bad','data', jsonb_build_object('id','qa-bad','email','qa-bad@example.invalid','roleIds', jsonb_build_array('no-such-role'))), now());
    insert into qa2 values ('invitation with an unknown role', 'ALLOWED (defect)');
  exception when others then insert into qa2 values ('invitation with an unknown role', 'refused ' || sqlerrm);
  end;

  -- an invitation naming a real role
  begin
    insert into public.records (id, collection, doc_id, tenant_id, data, updated_at)
    values ('membership_invitations:qa-good', 'membership_invitations', 'qa-good', 'nile-growth',
      jsonb_build_object('id','qa-good','data', jsonb_build_object('id','qa-good','email','qa-good@example.invalid','roleIds', jsonb_build_array(v_role.did))), now());
    insert into qa2 values ('invitation with a real role', 'allowed');
  exception when others then insert into qa2 values ('invitation with a real role', 'REFUSED ' || sqlerrm);
  end;

  delete from public.records where id in ('membership_invitations:qa-bad','membership_invitations:qa-good');
  insert into qa2 values ('test rows removed', (select case when count(*)=0 then 'yes' else 'no' end from public.records where id like 'membership_invitations:qa-%'));
end $$;
select step, result from qa2;

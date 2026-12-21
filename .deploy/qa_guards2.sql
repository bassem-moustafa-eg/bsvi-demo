drop trigger if exists invitation_role_guard on public.records;
create trigger invitation_role_guard
  before insert or update on public.records
  for each row execute function public.invitation_role_guard();

create temp table if not exists qa3 (step text, result text);
delete from qa3;
do $$
declare
  v_owner uuid := (select id from public.members where email = 'bassem.moustafa@pvm.demo');
  v_clerk uuid := (select id from public.members where email = 'ziad.hany@nilegrowth.demo');
  v_role record;
begin
  select r.id as rid, coalesce(r.data->'data'->>'id', r.doc_id) as did into v_role
    from public.records r
   where r.collection = 'governance_roles' and r.tenant_id = 'nile-growth' limit 1;

  perform set_config('request.jwt.claims', json_build_object('sub', v_clerk, 'role','authenticated')::text, false);
  begin
    update public.records set data = data where id = v_role.rid;
    insert into qa3 values ('clerk edits a role', 'ALLOWED (defect)');
  exception when others then insert into qa3 values ('clerk edits a role', 'refused ' || sqlerrm);
  end;

  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role','authenticated')::text, false);
  begin
    update public.records set data = data where id = v_role.rid;
    insert into qa3 values ('owner edits a role', 'allowed');
  exception when others then insert into qa3 values ('owner edits a role', 'REFUSED ' || sqlerrm);
  end;

  begin
    insert into public.records (id, collection, doc_id, tenant_id, data, updated_at)
    values ('membership_invitations:qa-bad3','membership_invitations','qa-bad3','nile-growth',
      jsonb_build_object('id','qa-bad3','data', jsonb_build_object('id','qa-bad3','email','qa@example.invalid','roleIds', jsonb_build_array('no-such-role'))), now());
    insert into qa3 values ('invitation with an unknown role', 'ALLOWED (defect)');
  exception when others then insert into qa3 values ('invitation with an unknown role', 'refused ' || sqlerrm);
  end;

  begin
    insert into public.records (id, collection, doc_id, tenant_id, data, updated_at)
    values ('membership_invitations:qa-good3','membership_invitations','qa-good3','nile-growth',
      jsonb_build_object('id','qa-good3','data', jsonb_build_object('id','qa-good3','email','qa2@example.invalid','roleIds', jsonb_build_array(v_role.did))), now());
    insert into qa3 values ('invitation with a real role', 'allowed');
  exception when others then insert into qa3 values ('invitation with a real role', 'REFUSED ' || sqlerrm);
  end;

  delete from public.records where id in ('membership_invitations:qa-bad3','membership_invitations:qa-good3');
  insert into qa3 values ('test rows removed', (select case when count(*)=0 then 'yes' else 'no' end from public.records where id like 'membership_invitations:qa-%'));
end $$;
select step, result from qa3;

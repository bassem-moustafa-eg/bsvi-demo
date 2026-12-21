drop trigger if exists invitation_role_guard on public.records;
create trigger invitation_role_guard
  before insert or update on public.records
  for each row execute function public.invitation_role_guard();

create temp table if not exists qa5 (step text, result text);
delete from qa5;
do $$
declare
  v_owner uuid := (select id from public.members where email = 'bassem.moustafa@pvm.demo');
  v_role text;
begin
  select coalesce(r.data->'data'->>'id', r.doc_id) into v_role
    from public.records r
   where r.collection = 'governance_roles' and r.tenant_id = 'nile-growth' limit 1;

  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role','authenticated')::text, false);

  begin
    insert into public.records (id, collection, doc_id, tenant_id, data, updated_at)
    values ('membership_invitations:qa-bad5','membership_invitations','qa-bad5','nile-growth',
      jsonb_build_object('id','qa-bad5','data', jsonb_build_object('id','qa-bad5','email','qa@example.invalid','roleIds', jsonb_build_array('no-such-role'))), now());
    insert into qa5 values ('invitation with an unknown role', 'ALLOWED (defect)');
  exception when others then insert into qa5 values ('invitation with an unknown role', 'refused ' || sqlerrm);
  end;

  begin
    insert into public.records (id, collection, doc_id, tenant_id, data, updated_at)
    values ('membership_invitations:qa-good5','membership_invitations','qa-good5','nile-growth',
      jsonb_build_object('id','qa-good5','data', jsonb_build_object('id','qa-good5','email','qa2@example.invalid','roleIds', jsonb_build_array(v_role))), now());
    insert into qa5 values ('invitation with a real role (' || v_role || ')', 'allowed');
  exception when others then insert into qa5 values ('invitation with a real role', 'REFUSED ' || sqlerrm);
  end;

  delete from public.records where id in ('membership_invitations:qa-bad5','membership_invitations:qa-good5');
  insert into qa5 values ('test rows removed', (select case when count(*)=0 then 'yes' else 'no' end from public.records where id like 'membership_invitations:qa-%'));
end $$;
select step, result from qa5;

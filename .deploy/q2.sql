select string_agg(line, E'\n' order by ord) as ddl from (
  select 1 as ord, '-- policies' as line
  union all
  select 2, 'create policy ' || policyname || ' on public.' || tablename || ' as ' || lower(permissive) || ' for ' || lower(cmd) || ' to ' || array_to_string(roles, ', ') || case when qual is not null then ' using (' || qual || ')' else '' end || case when with_check is not null then ' with check (' || with_check || ')' else '' end || ';'
  from pg_policies where schemaname = 'public'
  union all
  select 3, '-- grants'
  union all
  select 4, 'grant ' || string_agg(privilege_type, ', ' order by privilege_type) || ' on public.' || table_name || ' to ' || grantee || ';'
  from information_schema.role_table_grants where table_schema = 'public' and grantee in ('anon','authenticated') group by table_name, grantee
) x;

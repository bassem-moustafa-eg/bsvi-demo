select string_agg(line, E'\n' order by ord) as ddl from (
  select 1 as ord, '-- columns' as line
  union all
  select 2,
    'alter table public.' || c.relname || ' add column if not exists ' || a.attname || ' ' ||
    format_type(a.atttypid, a.atttypmod) ||
    case when a.attnotnull then ' not null' else '' end ||
    case when pg_get_expr(d.adbin, d.adrelid) is not null then ' default ' || pg_get_expr(d.adbin, d.adrelid) else '' end || ';'
  from pg_attribute a
  join pg_class c on c.oid = a.attrelid
  join pg_namespace n on n.oid = c.relnamespace
  left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
  where n.nspname = 'public' and c.relkind = 'r' and a.attnum > 0 and not a.attisdropped
  union all
  select 3, '-- indexes'
  union all
  select 4, indexdef || ';'
  from pg_indexes where schemaname = 'public'
  union all
  select 5, '-- constraints'
  union all
  select 6, 'alter table public.' || c.relname || ' add constraint ' || con.conname || ' ' || pg_get_constraintdef(con.oid) || ';'
  from pg_constraint con join pg_class c on c.oid = con.conrelid join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
  union all
  select 7, '-- row level security'
  union all
  select 8, 'alter table public.' || c.relname || ' ' || case when c.relrowsecurity then 'enable' else 'disable' end || ' row level security;'
  from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname='public' and c.relkind='r'
) x;

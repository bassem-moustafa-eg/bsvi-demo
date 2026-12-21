# The database, in the repository

The database is a Supabase project (`ckdiiqlbdqdvpzvexzah`). Until 21 December
2026 nothing about it — tables, policies, functions, triggers — existed in the
repository: it lived only inside the hosted project, so a change made there left
no trace and could not be reviewed.

## What is here

| File | What it holds |
| --- | --- |
| `schema/001_tables.sql` | Every table, column, type, default, index, constraint and the row-level-security state, read from the catalog on 21 Dec 2026. |
| `migrations/20261221_0001_approval_guestlinks_audit.sql` | The first reviewed change: the approval workflow function, guest links scoped to their tenant, the delete grant on `guest_links`, and the append-only audit trail. Applied and verified. |

## What is not captured yet

Policies, grants, function bodies and triggers. They were read during the audit
(policies: 9, functions: 13, triggers: 4) but the capture did not survive the
round trip from the SQL editor to a file, so they are **not** written here by
hand — a transcription is not a source of truth.

The queries that produce them, to run in the SQL editor:

```sql
-- policies
select 'create policy '||policyname||' on public.'||tablename||' as '||lower(permissive)
     ||' for '||lower(cmd)||' to '||array_to_string(roles,',')
     ||coalesce(' using ('||qual||')','')||coalesce(' with check ('||with_check||')','')||';'
from pg_policies where schemaname='public' order by tablename, policyname;

-- grants
select 'grant '||string_agg(privilege_type,', ' order by privilege_type)
     ||' on public.'||table_name||' to '||grantee||';'
from information_schema.role_table_grants
where table_schema='public' and grantee in ('anon','authenticated')
group by table_name, grantee;

-- functions and triggers
select pg_get_functiondef(oid) from pg_proc p
  join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and p.prokind='f';
select pg_get_triggerdef(oid) from pg_trigger t
  join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace
 where not t.tgisinternal and n.nspname='public';
```

The next batch writes their output into `schema/002_policies.sql` and
`schema/003_functions.sql` as produced, not retyped.

## Rules for changing the database

1. Write the change as a file in `migrations/`, named `yyyymmdd_nnnn_<what>.sql`.
2. Read it before running it; it must be reversible or additive (`if not
   exists`, `create or replace`).
3. Apply it to the live project and verify the effect with a query that proves
   it — not by reading the migration back.
4. Record in the migration what was wrong before it.

## Edge functions

The function source lives here now, pulled from the project with the Supabase CLI:

```
supabase functions download <name> --project-ref ckdiiqlbdqdvpzvexzah
supabase functions deploy <name> --project-ref ckdiiqlbdqdvpzvexzah --no-verify-jwt --yes
```

`--no-verify-jwt` is how these are deployed today: each function checks the
caller itself (a real user JWT, a link token or the demo switch) rather than
relying on the platform gate. Keep it that way unless the function is changed to
expect the platform's own check.

Authentication is a scoped Supabase access token: Edge Functions, read and write,
this project only, held in the vault and never in the repository. Nothing else is
granted to it — it cannot touch the database, auth or billing.

The deploy was proved on 21 December 2026 by redeploying `guest-link` unchanged
and confirming the function still answers (`LINK_INVALID` for an unknown token,
the demo guest still mints).

## Capturing policies, triggers, grants and functions

The live database holds objects that were created by migration and are not yet
all mirrored in this folder. What is captured today:

- `schema/001_tables.sql` — tables, columns, indexes, constraints, RLS flags.
- `schema/002_policies.csv` — every RLS policy in `public`, with its command,
  roles, USING and WITH CHECK expressions, exported from the project's SQL editor.

Still to capture: trigger definitions, table grants and function bodies
(`pg_get_triggerdef`, `information_schema.role_table_grants`,
`pg_get_functiondef`). The SQL editor's result grid is canvas-rendered, so the
export path is Export -> Copy as CSV; a script that writes the rows into a
temporary table and reads them back through PostgREST is the fallback.

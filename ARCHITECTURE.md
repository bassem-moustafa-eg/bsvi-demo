# Architecture

The deployed system has three parts: a static React build on GitHub Pages, a
Supabase project holding data and identity, and edge functions that hold the only
privileged key.

## Runtime

```
browser ── static build (GitHub Pages)
   │  anon key + the signed-in user's JWT
   ├──────────────► Postgres (records, members, tenants, sectors, …)  ← RLS decides
   └──────────────► Edge functions (admin-invite, invite-mail, demo-guest, guest-link,
                                    admin-provision, ai)  ← service-role key lives here
```

The build is static: there is no server of ours in the read path. Everything that
needs authority runs in an edge function.

## Data model

`records` is the document store. One row per document:

| column | meaning |
| --- | --- |
| `id` | `collection:doc_id` (or `collection:tenant:doc_id` for tenant-scoped documents) |
| `collection` | the logical collection, e.g. `branch_metrics`, `membership_invitations` |
| `doc_id` | the document's own id inside its collection |
| `tenant_id`, `branch_id`, `region_id` | the scope the row belongs to; RLS reads these |
| `data` | `{ id, data: { …payload… } }` — the wrapper is kept so the app and the seeded rows agree |

`members` is identity plus scope: `id` (= auth user id), `email`, `role`, `role_ids`,
`tenant_id`, `scope_type`, `scope_id`, `is_owner`, `can_write`, `status`.

## Row-level security

RLS is enabled on every table in `public`. All policies apply to `authenticated`;
there is no policy for `anon`, so an unauthenticated caller gets nothing.

| Table | Policy | Command | Effect |
| --- | --- | --- | --- |
| records | `records_read` | SELECT | active member of the row's tenant; branch scope narrows to that branch (tenant-wide rows stay visible) |
| records | `records_write` | ALL | same, and `can_write` must be true |
| records | `guest_link_live` | SELECT | a guest viewer reads only while their guest link is live |
| members | `members_self` | SELECT | a member reads their own row |
| members | `guest_link_live_members` | SELECT | a guest viewer reads members only while their link is live |
| tenants | `tenants_read` | SELECT | a member reads only their own tenant |
| sectors | `sectors_read` / `sectors_write` | SELECT / ALL | shared sectors or the member's tenant; write needs `can_write` |
| guest_links | `guest_links_tenant` | ALL | tenant admins with `can_write` manage their own links |

Verified on 20 Dec 2026 against the live project:

- anon `SELECT` and `INSERT` on `records` and `members` → `401`, `permission denied`;
- a demo guest session reads 429 `records` rows, all of them `tenant_id = pvm-demo`,
  one member row and one tenant row;
- the same guest `INSERT` → `403`, row-level security violation;
- the same guest `UPDATE` on a visible demo row → 200 with zero rows affected, and
  the row is unchanged on re-read.

## Edge functions

| Function | Purpose |
| --- | --- |
| `admin-invite` | Creates the account and one-time link, sends the Arabic invitation through Brevo, records the invitation and audits it. Actions: create/send, `resend`, `revoke`, `mark`. |
| `invite-mail` | Standalone Arabic invitation mail through Brevo for a link minted elsewhere. |
| `demo-guest` | Mints a read-only guest session for the demo tenant. |
| `guest-link` | Issues and revokes guest links for a tenant. |
| `admin-provision` | Seeds a tenant's collections. |
| `ai` | The analyst: refuses anything that is not a real user JWT and sees only the packet the client sends. Holds the model key as a secret. |

Secrets (`BREVO_API_KEY`, the model key, the service-role key) are function
secrets. None of them appears in the repository, the working tree or the bundle;
the only key that ships is the anon key, which grants nothing by itself.

## Build and deploy

```bash
npm run build
cp -r dist /tmp/release && cd /tmp/release && touch .nojekyll
git init && git add -A && git commit -m "release"
git push --force <remote> HEAD:gh-pages
```

`main` carries the source; `gh-pages` carries only the built output. Pages serves
from a CDN that lags a fresh deploy by up to about a minute, which is why
`public/boot.js` exists: a page that pairs new HTML with an old chunk used to hang
on the boot spinner forever, and now it says what happened and offers a retry.

## Invariants

1. The demo is read-only and fictional. Nothing reachable from the public guest
   carries a real identity, and `can_write` is false for guests.
2. Access is decided by policies, never by hiding a control.
3. A number on a screen comes from the analytics modules, and a sector's formula
   comes from `sectorSpecs.js` with its published source.
4. No secret in the repository, the bundle, or a message.

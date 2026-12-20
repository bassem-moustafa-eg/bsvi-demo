# PVM — Profit Visibility & Decision Intelligence

A multi-branch performance and profitability workspace for BSVI Technology:
Arabic-first with English, RTL throughout, sector packs that change what a
branch records and which figures it is judged on.

- Live: https://bassem-moustafa-eg.github.io/bsvi-demo/
- Repository: this one. `main` holds the source that produced the deployed
  build; the built output lives on the `gh-pages` branch.
- Backend: Supabase project `ckdiiqlbdqdvpzvexzah` (Postgres, Auth, Edge Functions).

## Running it

```bash
cp .env.example .env.local     # project URL + anon key (public client config)
npm install
npm run dev                    # http://localhost:5173
npm run build                  # static output in dist/
```

Deployment is a push of `dist/` to `gh-pages`. GitHub Pages serves it from a CDN,
so an asset from a fresh deploy can 404 for about a minute while the edge copies
swap; the app now says so instead of showing an endless spinner (see below).

## How it is put together

| Layer | Where | What it does |
| --- | --- | --- |
| Shell | `src/App.jsx`, `src/components/AppShell.jsx` | Routes, navigation groups, header, sector switch, language switch. |
| Entry step | `src/pages/ChooseSector.jsx`, `src/data/sectorProfiles.js` | Pick a sector before any screen; it sets the words, the navigation order and the first screens, and is remembered on the device. |
| Sector substance | `src/data/sectorSpecs.js`, `src/pages/SectorPlaybook.jsx` | Per sector: what counts as a record, metrics with formulas and sources, cost lines, terms, report sets, entry types. |
| Data | `src/lib/db.js`, `src/data/*Provider.jsx` | Supabase reads and writes through `records`, scoped by the caller's membership. |
| Live hooks | `src/lib/useLive.js` | `useLiveShared(collection, {order, limit, filters})` returns `{data, loading, error, refetch}` and re-reads when its collection changes. |
| Auth | `src/auth/AuthProvider.jsx` | Supabase Auth sessions; owner, staff and the read-only demo guest. |
| Analytics | `src/data/analytics.js`, `bsvi.js`, `decision.js`, `finance.js`, `sectorAnalytics.js` | Pure functions over the monthly dataset. Every figure on a screen comes from here. |
| Copy | `src/i18n/messages.js`, `extra.js`, `late.js`, `sectorWords.js` | Every user-visible string is a key in both languages. |
| Boot guard | `public/boot.js`, `src/main.jsx` | A chunk that fails to arrive states what happened and offers a retry instead of a silent spinner. |

## Data and access

Postgres holds a small set of tables. `records` is a document store: one row per
document, keyed `collection` + `doc_id`, with the payload in `data`. `members`
maps an auth user to a tenant, a scope (tenant / region / branch) and a role.
`tenants`, `sectors`, `guest_links`, `ai_quota` and `attestation_keys` support the
rest.

Row-level security, not the UI, decides what a session can read and write. The
policies are listed with their effect in `ARCHITECTURE.md`. The short version:

- nothing is readable by an unauthenticated caller;
- a member reads only rows of their own tenant, narrowed to their branch when
  their scope is a branch;
- a write needs `members.can_write`, so the demo guest and read-only roles cannot
  write even if a screen offers the control;
- the public demo lives in its own tenant (`pvm-demo`) with fictional data, and
  the guest session is minted by the `demo-guest` function, not by a shared password.

The anon key in `.env.example` is public client configuration and ships in the
bundle by design; it grants nothing on its own. The service-role key exists only
as an edge-function secret. `.env.local` and `.env.production` are untracked.

## Mail

Invitations are created and mailed by the `admin-invite` edge function: it makes
the account and the one-time link with `generateLink` (which sends nothing) and
delivers the message itself through Brevo from `technologybsvi@gmail.com`, in
Arabic with RTL, stating the inviter, the role and the expiry. The sender allows
300 messages a day and 100 an hour. The company domain is not yet authenticated
in Brevo, so the visible From is Brevo's relay address and replies rely on the
Reply-To header.

## Sectors

Ten packs ship today: lending and microfinance, restaurants, hotels, retail
chains, wholesale and warehousing, pharmacies, companies with a few branches,
single-branch companies, transport and shipping, and other industrial sectors.
Each pack carries its own record definition, metrics with formula and published
source, cost logic, vocabulary, report sets and entry types. Sources include
CGAP, USALI, ISO 22400-2, ASCM SCOR, NCPA and Panteia/KiM; the playbook screen
shows each formula next to its source, and says plainly which figures are demo
data.

## Checks

The QA scripts used while building are `*.cjs` files next to the app; they are
gitignored and never ship. They drive a headless Chrome over the deployed build:
route sweeps, RTL checks at 390 px, invitation flows and the boot-guard test.
There is no automated test suite in the repository yet; that is a known gap.

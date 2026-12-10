# PVM — Profit Visibility & Decision Intelligence

A multi-branch microfinance BI workspace (Arabic + English, RTL) rebuilt to run
without Whacka. Static build, no server, no third-party services.

## Run it

```bash
npm install
node scripts/build-seed.mjs   # rebuild the encrypted bundles from ../data
npm run dev                   # http://localhost:5173
npm run build                 # static output in dist/
```

## How it is put together

| Layer | Where | What it does |
| --- | --- | --- |
| Crypto | `src/lib/crypto.js` | PBKDF2-SHA256 (210k) derives a key-encryption key; AES-GCM unwraps bundle keys and decrypts payloads. |
| Session | `src/lib/session.js` | Sign-in by unwrapping keys (a wrong password fails the GCM tag, no password is stored), 7-day session, sign-out wipes the store. |
| Data | `src/lib/store.js` | Decrypted rows in memory, filtered by the account's branch scope on every read, local write overlay, change subscriptions. |
| Hooks | `src/lib/useLive.js` | `useLiveShared(collection, {order, limit, filters})` returns `{data, loading, error, refetch}`. |
| Seed build | `scripts/build-seed.mjs` | Encrypts the exported collections into `public/secure/`, writes `accounts.json` (salts + wrapped keys) and a credential sheet outside the app. |
| Analytics | `src/data/analytics.js`, `bsvi.js`, `decision.js`, `finance.js` | Pure functions over the reported monthly dataset. Every number on screen comes from here. |
| Analyst | `src/lib/insight.js` | Deterministic bilingual answers for the Copilot. No model, no network. |
| Screens | `src/pages/*` | 60 routes behind `src/App.jsx`; each renders inside `RouteBoundary` so one failure cannot blank the workspace. |
| Copy | `src/i18n/messages.js` (1995 keys per language), `extra.js`, `late.js` | Every user-visible string is a key in both languages. |

## Security model, stated plainly

The deployment is static, so there is no server to enforce access. Instead:

- Each dataset is encrypted at rest; the published files are ciphertext.
- An account carries only the keys for its own scope, sealed with its password.
- A branch manager's session therefore never contains another branch's rows.
- Permissions and module gates are evaluated in the app on every screen and action.

What this does not do: it cannot stop someone who holds a valid account from
reading what that account is entitled to, and there is no server-side audit of
reads. Writes are local to the browser.

## Adding a screen

1. Add the route in `src/App.jsx` and the entry in `src/data/nav.js`.
2. Read data with `useLiveShared` and the analytics helpers; never hardcode a figure.
3. Add every string to `extra.js` (or `late.js`) in both languages.
4. Check it in Arabic: `dir="rtl"` mirrors layout, so use logical utilities
   (`ps-`/`pe-`, `ms-`/`me-`, `text-start`) rather than left/right.

## Backend (live) and the open bug

Sign-in, data and scoping now run on Supabase (project `bsvi-demo`, ref `ckdiiqlbdqdvpzvexzah`,
region eu-west-1, free tier). Postgres holds `records` (282 rows, his 28 collections) and
`members` (17 accounts mapped to tenant / region / branch). Row-level security decides what each
token may read; verified: owner 282 rows, Cairo region 152, Heliopolis branch 134.

The analyst is a Supabase edge function (`supabase/functions/ai`) holding an OpenRouter key as a
secret. It refuses anything that is not a real user JWT and only sees the packet the client sends.

**Open bug, fix first.** On the deployed build the shell renders but the screens come up empty:
the store hydrates after the shell mounts, `DataProvider`'s `month` state never initialises, and
every screen filters by `month`, so nothing shows. Suspects, in order:
1. `src/data/DataProvider.jsx` lines 16-22 — the month effect depends on `months`, which is
   `useMemo(monthsOf(metrics))`; confirm `metrics` actually changes identity when the store emits.
2. `src/lib/useLive.js` — check the subscription re-reads after `hydrate()` emits `'*'`.
3. `src/lib/session.js` — `loadEverything()` hydrates before `announce()`, so the store should be
   full at mount; prove it by logging `all('branch_metrics').length` right after hydrate.
Diagnose before changing anything: the first backend build showed real numbers (EGP 1.6m for the
Heliopolis manager) at 10:30 and the same build shows empty at 10:40, so something in the timing
or the live-query hook is the difference, not the data path.

### Newer evidence (same build, different behaviour)

Build `6572d61` (first backend build) showed real numbers at 10:30 and then hung on
"Loading intelligence…" at 10:40 with the same asset hash served. That points away from the data
path and toward the route layer: "Loading intelligence…" is `common.loading`, used as a route
Suspense fallback, so a lazy route chunk that fails to load would leave the shell up and the screen
blank forever. First check next run, in this order:
1. Open the deployed build and read the browser console for a chunk load / import error, and check
   each `assets/*.js` referenced by the served `index.html` returns 200. Pages serves a CDN copy
   that lags a fresh deploy, so a page loaded during the switch can pair new HTML with old chunks.
2. Only if the console is clean, go back to the `DataProvider` month / `useLive` subscription theory.
3. Do the whole test on a fresh deploy with a cache-busting query string, and give the CDN a minute
   before judging the result.

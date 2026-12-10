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

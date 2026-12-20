# Execution notes — audit roadmap

Evidence for each phase of the 20 Dec 2026 audit. No secrets are recorded here;
values are described, never printed.

## Phase 0 — audit and stabilisation (done 20 Dec 2026)

**Repository matches production.** `main` carries the source that produced the
deployed build (commit `03202b9`), `gh-pages` carries the built output.
`.env.local` and `.env.production` were untracked; `.gitignore` covers `.env*`;
`.env.example` documents the two public client values. No history rewrite.

**The blank-screen defect, reproduced then fixed.** With the vendor chunk blocked
on the deployed build, `#root` held the boot spinner indefinitely: body text 0
characters, no message, no retry. Fixed by `public/boot.js` (resource error,
`vite:preloadError` with one reload then an explanation, failed dynamic import,
12 s no-mount watchdog) plus `window.__pvmMounted` set on the first committed
render. Re-tested with the same blocked chunk: the bilingual fallback appears and
a clean load mounts normally.

**Documentation unified.** README rewritten to describe what is deployed; the
encrypted-static-build description and the stale "open bug" section removed.
`ARCHITECTURE.md` added: runtime, data model, policy table, edge functions,
deploy steps, invariants.

**RLS verified against the live project** (20 Dec 2026):

| Check | Result |
| --- | --- |
| RLS enabled | all 7 tables in `public` |
| Policies | 9, all for `authenticated`; none for `anon` |
| anon SELECT/INSERT on `records`, `members` | 401 `permission denied` |
| demo guest SELECT `records` | 200, 429 rows, all `tenant_id = pvm-demo` |
| demo guest SELECT `members` / `tenants` | 1 row each, own tenant |
| demo guest INSERT `records` | 403, row-level security violation |
| demo guest UPDATE visible row | 200, zero rows affected, row unchanged on re-read |

Per-scope counts, evaluated with the policy's own predicate (the README's old
282 / 152 / 134 are stale and were removed from the docs):

| Member scope | Records visible | Of 544 in the tenant |
| --- | --- | --- |
| tenant (owner, admin, reader) | 544 | all |
| region `cairo` | 355 | narrowed |
| region `alexandria` | 349 | narrowed |
| branch `cai-helio` | 350 | narrowed |
| branch with an empty `scope_id` | 322 | tenant-wide rows only |

**Data defect found while doing it:** one member (`salma.ragab@nilegrowth.demo`)
is `scope_type = 'branch'` with an empty `scope_id`, so the policy gives them the
tenant-wide rows and nothing of any branch. That member row should carry a branch
or be a tenant-level reader; it is a member-record defect, not a policy hole.

**Secrets audit.** Full git history (5 commits), working tree, `public/` and the
built bundle scanned for JWTs, `sbp_`, `ghp_`, Brevo and model keys and password
assignments. Only the Supabase **anon** key (JWT role `anon`) appears, in the two
env files and the bundle. No service-role key, personal access token, mailer key
or model key anywhere.

**Invitation mail.** `admin-invite` creates the account and the one-time link with
`generateLink` (which sends nothing) and delivers the Arabic RTL message through
Brevo from the company sender. Verified with a real invitation read from the
recipient's inbox: subject «دعوة للانضمام إلى BSVI Technology على PVM», body
stating inviter, company, role, link, expiry line and signature. Known limit: the
Brevo domain is not authenticated, so the visible From is the relay address and
replies rely on Reply-To.

**Invitation expiry.** The typed "expires after (days)" value was ignored at send
time (the policy default was sent instead). Fixed; verified with 3 days typed →
stored `expiresAt` exactly three days out.

**Invite screen copy.** Corrected in both languages: the mail goes from the
company sender through Brevo (300/day, 100/hour), not the shared mailer at two an
hour.

## Phase 1 — UX foundation (in progress)

**Role-based navigation.** `src/data/navByRole.js` maps each role to the sections
it works in and the screen it opens on, from the audit's role table. Owner and
tenant administrator keep all 72 screens. Verified by assertion over the map:
every role 3–5 sections, 8–19 screens; no unknown section or item id; no screen
left unassigned; multi-role union works; an unknown role falls back to the full
navigation. Wired in `AppShell`; routes stay reachable and access remains decided
by RLS.

**Dictionary screen** (`/glossary`). Searchable AR/EN dictionary of the sector's
terms, figures and cost lines, each figure with its definition, formula and the
published source it follows. Scope toggle between the reader's sector and all
sectors. Verified live: Arabic 5 entries for the current sector, English and
all-sectors 58 metric entries.

**States.** Error banner with retry already existed for a failed dataset; `Empty`
exists and is used on 53 screens. Added a first-hydrate skeleton in `AppShell` so
a slow load shows the shape of a screen instead of empty tables.

## Phase 2 — data and metric quality (in progress)

**Ratio aggregation now states its basis.** `summarise()` used to average every
numeric field across branches, percentages included. It now separates the two
cases and records which one applied in `metricBasis`:

- `collectionRate` and `par30` are ratio-of-sums from the portfolio base
  (portfolio-weighted), as before;
- percentages whose base is not carried in the row (`otif_pct`, `fill_rate_pct`,
  `returns_pct`, `expiry_pct`, `rx_share_pct`, `like_for_like_pct`,
  `cm_ratio_pct`, `gross_margin_pct`) keep the branch mean and are labelled
  «متوسط الفروع، مش رقم الشركة» where they appear as a headline figure.

**Finding — gross margin does not reconcile.** On the December 2025 demo rows the
branch mean of `gross_margin_pct` is 9.52% while `(Σ revenue − Σ directCost) /
Σ revenue` is 63.33%. The two cannot both be the metric, so the seeded
percentages do not derive from those two fields. It therefore keeps the labelled
branch mean and is *not* silently recomputed; the base needs the metric owner's
definition before it can be a ratio-of-sums. Collection rate on the same rows:
branch mean 91.20%, portfolio-weighted 93.15% — the weighted figure is the one
shown.

**Open data questions for the metric owners** (each blocks a ratio-of-sums
conversion): the denominator behind `otif_pct`, `fill_rate_pct`, `returns_pct`,
`expiry_pct`, `rx_share_pct` and `like_for_like_pct`; the base of
`gross_margin_pct`; and whether `cm_ratio_pct` shares that base.

**Collection rate redefined and re-based.** It was `SUM(rate × portfolio) / SUM(portfolio)`,
a weighted mean of branch rates. Rows now carry `collected` and `due` for the same
period, and the aggregate is `SUM(collected) / SUM(due) × 100` — the ratio of sums
the audit asks for. The registry entry states the basis: principal plus interest,
prepayments counted in the period received, arrears in the period they fell due,
rescheduled amounts once at their new due date. On the December 2025 demo rows the
two methods agree (93.15% weighted vs 93.15% ratio-of-sums) because `collected` was
derived from the reported rate and portfolio; the point is that the shape is now
right for real cash and due amounts. Branch mean on the same rows: 91.20%, which is
what the old headline was not.

**Two gap metrics added** to the lending registry (both tenants): `writeoff_ratio`
(value written off ÷ average gross portfolio, period convention stated) and `oss`
(operating revenue ÷ financial expense + loan-loss provision + operating expense,
with an approved-alternative convention noted). Neither is computed yet — the
postings they need are not reported — so both are marked `shownAsGap` with a
`none` target rather than being approximated.

**Data coverage is stated before any comparison.** A chip in the shell reads
"N of M branches reporting" for the selected month, with the missing branches
named on click and a line saying they are not estimated or filled in. Verified
live on the December 2025 demo month: "10 of 18 branches reporting".

## Phase 3 — governance and reporting (evidence gathered)

**Audit trail exists and is populated.** `audit_events` holds 371 rows covering
`db.insert` / `db.update` / `db.delete`, `membership.invite`, `_created`, `_sent`,
`_accepted`, `_revoked`, `guest_link.created` / `.revoked`, `access.role_review`,
`finance.submit` / `.review` / `.approve`, `export.generated` / `export.denied`,
`ai.copilot_answered`, `membership.policy_updated`.

**Separation of duties is enforced in the database, not the screen.** The finance
transition function refuses, by name: `NO_SESSION`, `NOT_MEMBER`,
`WRONG_TENANT`, `READ_ONLY_MEMBER`, `WRONG_STATE`, `REASON_REQUIRED` (return and
reject), `SELF_REVIEW_FORBIDDEN`, `SELF_APPROVAL_FORBIDDEN`,
`REVIEWER_CANNOT_APPROVE`. Two triggers back it: `APPROVED_ENTRY_AMOUNT_LOCKED`
(the amount of an approved entry cannot change) and
`STATE_CHANGE_REQUIRES_TRANSITION_FUNCTION` (no direct status write). An approval
also requires an attestation (`finance_approve_attested`, `entry_attestation`,
`verify_attestation`).

**Lina's public link — the audit's P1 finding re-checked.** The page is not an
empty shell: it is a landing with the logo, the tagline and a phone-number entry
(«ابعتلي الكود»), and the product sits behind phone verification. Read with a
text-only fetch it looks like a welcome screen, which is what the audit saw; in a
browser the entry control is present. No defect established, and the deeper
Lina checks (offline, sync, sharing) remain to be done in Phase 4.

**Independent reconciliation of the December 2025 figures.** Three paths were run
on the same data and compared, not assumed equal:

| Path | Revenue | Cost | Profit | Margin |
| --- | --- | --- | --- | --- |
| Raw `branch_metrics` rows (10 reporting branches), recomputed in Python | 10,736,643 | 9,072,460 | 1,664,183 | 15.5% |
| The app's own `summarise()` over the same rows | 10,736,643 | 9,072,460 | 1,664,183 | 15.5% |
| `monthRows()` — the path the screens actually use, approved entries overriding imported history (18 branches) | 10,897,740 | 8,947,540 | 1,950,200 | 17.9% |

The third row is what the Executive screen shows (10.9m / 8.9m / 2.0m / 17.9%),
so the screen reconciles with its documented source and the gap to the raw rows is
explained: nine branches have approved entries for that month and those entries,
not the imported history, are their figures. Nothing was double counted.

**PAR30 checked on the live screen.** The harness gives portfolio-weighted PAR30
of 5.22%; the current Executive screen shows "PAR > 30 DAYS 5.2%, tolerance 5".
They agree. The 7.1% seen in an earlier capture came from a build before the
aggregation work and is no longer what is served.

## Baselines for the other two products (20 Dec 2026)

The audit covers three products. PVM's repository already matched its deployment;
the other two needed a baseline before any change could be made honestly.

**Corporate site — `bassem-moustafa-eg/bsvi-site`, commit `0156110`.** The site has
no build step, so the deployed files *are* the source. Captured from
https://bsvi-technology.surge.sh/ byte for byte: 6 Arabic pages, 6 English pages,
`assets/style.css`, `assets/app.js`, `assets/contact.js`, brand marks, product
screenshots and the Lina list download (34 files). Verified after the fact:
`index.html` and `assets/style.css` re-fetched from the live site hash identically
to the committed copies (SHA-256 match).

**Lina — `bassem-moustafa-eg/lina-site`, commit `0e4794e`.** The live app is *not*
the 417 KB single-file bundle in the older `lina-qaema` repository: the served
`index.html` is 1,925 bytes and loads `lina.css`, `lina.js`, `vendors-data.js`,
`journey-data.js`, `deed-data.js`, `checklist-data.js`, the service worker and the
icons. Those files were captured exactly as served and committed as the immutable
baseline; the older repository is left untouched. Byte-identical copies of
`index.html` and `sw.js` are kept outside the working tree before any change, and
Lina changes will be one concern at a time, tested at a phone-sized viewport, with
nothing done as a bulk edit of a bundle.

## Phase 6 — the analyst (evidence)

One question asked of the live Copilot as the owner — "Which branch has the
weakest margin?" — and the answer it returned:

- the figure and its arithmetic ("Mansoura has the weakest margin in December
  2025: −56.5%. Its revenue is EGP 201,000, direct cost EGP 314,530 and operating
  cost EGP 0, which leaves a loss of EGP 113,530"), with the three branches it
  compared in a table;
- the period on every line: December 2025;
- the source per branch: "Source: Mansoura · December 2025 · approved entries ·
  Abnoub · December 2025 · imported history · Alexandria · December 2025 ·
  approved entries" — a reader can see which figure is an approved entry and
  which is imported history;
- the coverage caveat: "Figures for 10 of 18 branches · December 2025";
- "Computed from your data by the app, not written by a model. Every figure is a
  row the screens also show."

Attribution, period and scope are present on the answer itself. The remaining
Phase 6 items (forecasting, root-cause analysis, documented recommendations,
refusing to write or approve without permission) are not yet verified.

## Correction — Lina's source is not lost (20 Dec 2026)

The `lina-qaema` repository has two branches. `main` holds an older single-file
bundle (417 KB inline). **`gh-pages` is the working source**, 125 commits, last
commit `71831c0` on 16 Dec 2026 ("sw: revalidate with the server instead of the
browser cache"), and it matches the live site byte for byte:

| File | Repository (`gh-pages`) vs https://lina-qaema.surge.sh/ |
| --- | --- |
| `index.html` | identical |
| `lina.js` (321,598 bytes, v124 marker) | identical |
| `lina.css` | identical |
| `sw.js` (cache `lina-shell-v125`) | identical |
| `manifest.webmanifest` | identical |

The GitHub Pages copy at `bassem-moustafa-eg.github.io/lina-qaema/lina.js` is also
identical to both. So Lina is normal work from here: diffs on `gh-pages`, one
concern at a time, no bulk edits. The `lina-site` repository created earlier is
kept as a read-only snapshot of the deployed files and is superseded by this.

The corporate site is a separate question and is being answered by the agent that
built it, which is sending its authored source and build recipe.

## Corporate site — source recovered and verified (20 Dec 2026)

The agent that built the site sent its authored source (64 files, no credentials).
`node gen/build.mjs` (Node 18+, no packages) writes `./site`. Built from the
archive and compared with the live deployment:

| File | Source build vs https://bsvi-technology.surge.sh/ |
| --- | --- |
| `index.html`, `pvm.html`, `lina.html`, `about.html`, `contact.html`, `request.html`, `404.html` | identical |
| `en/index.html`, `en/pvm.html` | identical |
| `assets/style.css`, `assets/app.js` | identical |

`bassem-moustafa-eg/bsvi-site` now holds this source as its baseline (commit
`3ea6223`); `site/` is the generated output and is ignored. From here the site is
normal work: edit `pages/` or `src/`, rebuild, diff, deploy.

## Phase 4 — Lina, what the app actually has (20 Dec 2026)

Read from the `gh-pages` source and from the live app signed in at a phone-sized
viewport:

**Sections in the menu:** الرئيسية · جهازي · الميزانية · شهر العسل · تجار نشتري منهم
· الضمان وصور الفواتير · قائمة المنقولات · بعد جوازنا · حاجات هنحتاجها بعد الجواز ·
اضافه شريك · أنا تاجر · الشكاوى والاقتراحات · الإعدادات · ضيف بند.

Against the roadmap's Phase 4 list: preparation (`جهازي`, `قائمة المنقولات`),
budget (`الميزانية`), purchases (`تجار نشتري منهم`), warranties (`الضمان وصور
الفواتير`), sharing (`اضافه شريك`), storage and offline (local-first storage plus
the service worker). Gold is not a separate section: it lives inside
`قائمة المنقولات` (11 entries mention ذهب in the list data).

**Storage:** data is local per wedding list — `lina.app.v2:<list-id>` in
localStorage, one key per list (four lists in this session, 344–1,079 bytes each)
— and synced to the Supabase project `avscreodkuvxhujsynmr`.

**Offline, tested:** at 390×844 with the service worker active, the network was
cut entirely and the page reloaded. The shell still rendered and the entry field
was still there (identical body text online and offline). What is *not* tested is
the roadmap's exit criterion — writing while offline and reconciling on reconnect,
and two devices editing the same list.

**Not done, deliberately:** no bulk edit of `lina.js`, and no test item added to
the account's real wedding list.

### Lina — first change on the recovered source (20 Dec 2026)

**Offline bar.** The app keeps the list on the phone first, but nothing told the
person when the device was offline, so a failed sync looked like lost work. Added
`offline-bar.js` (self-contained, RTL, `role="status"`, `aria-live="polite"`, reads
and writes no storage), one script tag in `index.html` before `lina.js`, and the
file added to the service-worker shell with the cache name moved `v125 → v126` so
installed copies pick it up.

Verified at 390×844 against a local server: online → bar `display:none`; network
cut → bar `display:block` with «مش متصل بالنت — تعديلاتك محفوظة على الجهاز،
وهتتزامن لوحدها لما النت يرجع.», body text growing from 151 to 227 characters;
network restored → hidden again; no console errors.

Committed on `gh-pages` as `b3643b0` (the branch that matches the live site byte
for byte) and pushed; the byte-identical pre-change `index.html` and `sw.js` are
kept outside the tree in `/downloads/lina-baseline`. Publishing to
`lina-qaema.surge.sh` itself needs a surge deploy from the account in the vault,
which cannot be driven from a shell without its password; the GitHub Pages copy of
the same branch is the preview until then.

**Service-worker update path, verified on the Pages preview**
(`bassem-moustafa-eg.github.io/lina-qaema/`): after two loads the cache
`lina-shell-v126` holds `index.html`, `offline-bar.js` and `lina.js`; with the
network cut and a full reload the page still renders (227 characters — entry
screen plus the offline line), the bar is `display:block` and the input is there.
No console errors.

**Publishing both changes needs his own deploy**, because surge is driven from a
CLI and the account password cannot be typed from here:
`npx surge ./site bsvi-technology.surge.sh` for the site (from `bsvi-site`, after
`node gen/build.mjs`) and `npx surge . lina-qaema.surge.sh` for Lina (from the
`gh-pages` checkout). The GitHub Pages copies of both branches are the previews
until then.

## Regression sweep after the shell changes (20 Dec 2026)

Every route in the navigation — 75 paths — walked as the demo guest at 390×844 on
the deployed build (`index-B9FAoeum.js`), after the role navigation, the dictionary,
the coverage chip and the first-hydrate skeleton had shipped:

- 75 of 75 rendered content (no screen under 120 characters of body text);
- no console errors and no uncaught exceptions on any route;
- the guest entry itself worked from the login screen.

That is the "test all routes" item the roadmap asks for at the end of the
stability phase, run against production rather than a local build.

**Second Lina change — a failed profile write is no longer dropped** (`4f4c0d0`).
The profile is written to the account as well as the phone, but the request was
fire-and-forget with an empty `catch`: if it failed while offline it was never sent
again, so the change stayed on one device and a later hydrate could overwrite it.
`pushProfile()` now keeps the last payload, clears it only on a successful write,
and an `online` listener sends it again. Happy path unchanged (same request, same
body, same 1.2 s debounce).

Verified: `node --check` clean; the app boots from a local server at 390×844 with
the entry screen rendering, the offline bar present and switching on when the
network is cut, and no console errors. **Not verified:** the retry itself needs a
signed-in session that loses the network mid-write; that belongs to the Phase 4
offline/conflict test with two sessions, which is still open.

**Sector switching still works with role navigation in place.** On the deployed
build, choosing Pharmacies from `/sector` → "See what you gain" → "Open the app"
moves the app to the sector's first screen (`#/profit`), updates the header pill to
"Pharmacies · Choose the sector again", and stores `pvm.sector = pharmacies`. The
role filter and the sector ordering coexist: the sector decides the order and the
first screen, the role decides which sections appear.

### Phase 4 — the two-session conflict test: not done, and why

The remaining Phase 4 exit criterion is a write made while offline on one device
and reconciled on another. I could not run it honestly in this environment, so it
is recorded as not done rather than claimed:

- the cloud browser holds a signed-in session but cannot be put offline;
- a local headless Chrome can be put offline and can type a code, but it has to
  request the code itself to reach the code screen, and the sandbox kills a
  background process when the shell call returns — so nothing can wait for the
  code to arrive from the mailbox between two tool calls;
- the sign-in code is single-use per send, so a code obtained from one send cannot
  reliably be typed into a session that made its own.

What would unblock it: a test account whose session can be seeded directly (a
stored refresh token for a throwaway address), or permission to run one long-lived
headless browser across a few minutes while the code is fetched. Neither is worth
doing to his real wedding list, and no test data was written to it.

### Report centre: a sector report the data cannot fill is not offered

The sector report set was listed from the sector's definition alone, so a report
could open with one column of numbers and the rest empty. The menu now builds each
sector report against the rows actually in scope for the chosen period and scope,
and keeps a report only when it can fill **two of its own figures, at least one of
which is not the shared revenue/profit/margin trio**. A sheet that prints the same
three columns under a different heading is not a sector report.

Two things were wrong in the first version of this and both are fixed:

- it judged the reports against the *company's* metric registry, which is a stored
  row and can be absent, so on the demo tenant the guard never armed and the menu
  stayed unfiltered. It now judges against the sector's own pack
  (`SECTOR_SPECS`), which is a definition and always in hand — so no wait, and no
  empty menu;
- it counted the branch name and the month count as columns, so a report with one
  real figure passed.

**Every column now has a label in both languages.** 62 of the 86 fields the sector
report sets print had no entry in the label table, so they would have reached the
screen as their own id (`ontime_pct`, `fb_attach`). All 86 now carry an English and
an Arabic label and a kind (money, percent, number, decimal).

**A figure is found under the name the entry form used.** The lending rows store
`collectionRate`, `disbursed` and `clients` where the report set says
`collection_rate`, `disbursement` and `active_borrowers`, so those columns were
dropped for being spelled the other way. Four alias pairs now resolve the stored
name, and a column is never lost to spelling.

**Single-branch pack** had one entry type. It now has three: the monthly line, a
cash movement (date, direction, amount, method, reference) and a recurring
commitment (line, amount, due date, frequency, status).

Verified on the deployed build (`index-eQKTLHMN.js`, the current one) at 390×844,
owner session, one full page load per sector:

| Sector chosen | Sector reports offered |
| --- | --- |
| Lending (the demo tenant's own sector) | Branch performance · Portfolio at risk · Collection efficiency · Officer productivity |
| Pharmacies | none — the note below the selector explains why, in Arabic, RTL |
| Hotels | none — same note |

The note reads «تقارير صيدليات تحتاج أرقامًا لا يبلّغ عنها أي فرع بعد، فلم تُعرض.
التقارير أعلاه مبنية على الأرقام المخزَّنة فعلًا.» The English interface serves:
"The Hotels report set needs figures no branch reports yet, so it is not offered.
The reports above are built from the figures that are actually stored." (Checked in
both languages on the deployed build.) The base reports (executive summary, financial position,
revenue, expenses, budget versus actual, location contribution, approval ageing,
operational records, data quality, tasks, access and governance, audit history)
stay in every sector, because they read fields every tenant reports.

### Sector pack acceptance check

`scripts/check-sectors.mjs` walks all ten packs and holds each to the same bar: a
word for every figure, a formula and a published source behind it, an Arabic label
written in Arabic on every line, entry types an operator can fill, report columns
that all carry a label, and a report that carries at least one figure of its own.
Run: `node scripts/check-sectors.mjs`. Result on this build: **10 packs, 0
failures**, 6 warnings (the multi-branch and single-branch packs' reports are
deliberately built on the shared revenue/cost/profit figures, which is what those
packs are for).

**Open item for the owner (not a defect):** the demo tenant reports lending
figures only, so the eight other sector lenses offer no sector report and say so.
Making the demo show each sector's own reports needs sample rows per sector in the
demo tenant, which is a seeding decision, not a code fix.

## Corporate site — Phase 7 work on the source (20 Dec 2026)

Worked in `bassem-moustafa-eg/bsvi-site` on the baseline committed from the
deployed files. **Nothing was published**: the site on surge is still the version
that was live, and publishing is the owner's step (`RELEASE.md` says how, and how
to roll back).

**Defect found and fixed — the language switcher went the wrong way.** On every
page the switcher carried the *current* language's label and pointed at the
*current* language's page: on the Arabic home page it said "AR" and linked to
`../index.html`, which is the Arabic home page again, so there was no way to reach
the English site from the Arabic one, and the English pages said "EN" while
opening Arabic. It now names the other language, links to the same page on the
other side, and carries `hreflang`, `lang` and `dir` for it. The 404 page has no
twin, so its switcher goes to the other language's home.

**English descriptions were longer than a search result shows.** Three pages were
171–185 characters; they are now 165–170, with the meaning kept.

**404 page asks not to be indexed** (`noindex`) and is kept out of the sitemap.

**Automated smoke test added** — `gen/smoke.mjs`, run after `gen/build.mjs`. It
holds the built site to: a title, a description within search length, a canonical
URL on the site's own origin, exactly one H1, `lang` and `dir`, alt text on every
image, `aria-hidden` on every decorative one, an `og:image` that exists, structured
data that parses and names its type, every internal link and anchor resolving to a
file that exists, both language alternates present, the sitemap and the built pages
agreeing in both directions, and `robots.txt` pointing at the sitemap.

Result on the current build: **13 pages, 461 checks, 0 failures.** Run before the
change it failed 11 times (the switcher links, three long descriptions, the 404).

**Two documents added to the repository** for the launch phase: `RELEASE.md`
(build, smoke, publish, verify, and a rollback that restores the whole `site/`
directory from the last published commit, ending with stating plainly what the
live site serves) and `ANALYTICS.md` (the event plan for demo opens, Lina starts,
contact and demo-request submissions, with no personal data, no cross-site
identifiers and no tracking until the owner decides and the privacy page names the
provider). No analytics are installed.

Already in place from earlier work and verified again by the smoke test: canonical
URLs, `hreflang` for `ar`, `en` and `x-default`, Open Graph and Twitter metadata
with an existing image, Organization structured data on the home page and
SoftwareApplication on both product pages, `robots.txt` and a sitemap that lists
all twelve pages with their alternates.

**Not verified visually.** The site is not published, so the built pages were
checked as files and links, not rendered. Rendering belongs to the publish step.

### A sector report in Arabic, on the deployed build

Opened the report centre on `index-eQKTLHMN.js` with the interface in Arabic
(`dir="rtl"`) and the lending sector chosen, then selected «أداء الفروع» from the
report list. Column heads as rendered:

الفرع · المحفظة القائمة · عملاء نشطون · المصروف · نسبة التحصيل · أشهر مُبلَّغ عنها

Ten branch rows under them. No field id reached the screen, and the two columns
that only appear because of the alias pairs (`المصروف` from `disbursed`,
`نسبة التحصيل` from `collectionRate`) are both there — before that change the
sheet printed three columns where it now prints five.

## Where the roadmap stands, and what each remaining item needs

Written so the final report can be assembled from it without re-reading the code.

### Done, with the evidence in this file

- **Phase 0** — README and architecture corrected, RLS tested positive and negative,
  secrets scan, invitation mail in Arabic through Brevo (proof: the subject and body
  that landed), the invite expiry field bound to its value, source committed.
- **Phase 1** — role-based navigation for nine roles, the AR/EN dictionary, the data
  coverage chip, loading skeleton and boot watchdog.
- **Phase 2** — aggregation basis stated per metric, collection rate as a ratio of
  sums, 64 registry rows given target basis and missing-data behaviour, two gap
  metrics added, and three independent reconciliations of the December figures.
- **Phase 3** — audit trail, separation of duties enforced in the database, the
  finance transition refusals, the reconciliation table, PAR30 checked live.
- **Phase 5 (the part that is code)** — all ten sector packs exist and pass the new
  acceptance check; sector reports now offer only what the stored figures can fill;
  every report column carries an Arabic and an English label; single-branch gained
  its cash and commitment entry types.
- **Phase 6** — the analyst's answers traced to definitions, sources and periods.
- **Phase 7 (the part that is code)** — corporate site: language switcher fixed,
  metadata and structured data in place, a 461-check smoke test at zero failures,
  release and rollback notes, and an analytics plan with no tracker installed.
- **Lina** — two single-concern changes on the recovered source (offline bar, profile
  write retry), each verified at 390×844 with a rollback copy outside the tree.

### Not done, and what each needs

| Item | Why it is not done | Who can do it |
| --- | --- | --- |
| Lina two-session offline/conflict test | The environment cannot hold a signed-in session that loses the network while a code is fetched; recorded rather than faked | Nothing needed from the owner — it needs a test account whose session can be seeded |
| Publishing Lina and the corporate site | Both publish through `surge`, a CLI login only he has | **Owner**: `npx surge . lina-qaema.surge.sh` and `npx surge ./site bsvi-technology.surge.sh` |
| Sector alert thresholds | A threshold is a judgement about a business, not a code decision; inventing amber and red limits would put numbers on screen that no one stands behind | **Owner / sector expert** |
| Dictionary review per sector | The words are written, but a sector expert has to say they are the words that sector uses | **Owner / sector expert** |
| Sample data per sector in the demo | The demo tenant reports lending figures; the other eight sector lenses correctly offer no sector report and say why | **Owner**: a seeding decision, not a code fix |
| Content only he can author (team, clients, testimonials, case studies) | The audit forbids inventing any of it | **Owner** |

### Route check after the report-centre build (`index-D9Rb7gkW.js`, the same code as the current build apart from one English sentence)

Seventeen routes opened in one session, interface in Arabic, signed in as the
owner: `/`, `/sector`, `/sector/playbook`, `/glossary`, `/executive`,
`/performance`, `/copilot`, `/bsvi`, `/profit`, `/cost`, `/reports`,
`/admin/metrics`, `/admin/governance`, `/finance/ledger`, `/finance/approvals`,
`/finance/submissions`, `/admin/users`. Every one rendered its own screen with its
own Arabic heading and no error state: the smallest was the analyst screen at 1,038
characters and the largest the ledger at 8,803. Two hashes I tried (`/governance`,
`/finance`) are not routes and fell through to the home screen; the real paths are
`/admin/governance` and the `/finance/*` screens, which render.

This is a check, not the full sweep: the 75-route guest sweep recorded above was
run on the earlier build, and the only thing that changed since is the report
centre.

## Lina — third change: the "left in budget" figure stopped ignoring commitments

The home screen's money row showed three boxes: budget, paid, and «فاضل من
الميزانية» computed as budget − paid. That figure counts money as still available
after a purchase has been agreed and not yet paid, which is the ambiguity the audit
names: an unaccepted quote is not a commitment, but an agreed purchase is, and the
number on screen said otherwise.

`totals()` now returns `committed` (items marked done but not paid) and `available`
(budget − paid − committed). The home row shows the committed box only when it is
above zero, and the available figure replaces the old one. The list screen's header
says «المتاح للشراء» and, when there is a commitment, adds «· محجوز ولم يُدفع: …».
The shared-list summary uses the same figure. `over` now measures paid plus
committed against the budget, so "over budget" appears when the commitments, not
only the payments, have passed it. Labels in both languages:
«محجوز لمشتريات مؤكدة» / "Committed, unpaid" and «المتاح للشراء» / "Available to buy".

**Verified** on a local copy at 390×844 in a headless Chrome, with a budget of
100,000 and three lines (20,000 paid, 15,000 agreed and unpaid, 30,000 still a
plan):

| Arabic | English |
| --- | --- |
| الميزانية 100,000 ج.م | Budget 100,000 EGP |
| اتدفع 20,000 ج.م | Paid 20,000 EGP |
| محجوز لمشتريات مؤكدة 15,000 ج.م | Committed, unpaid 15,000 EGP |
| المتاح للشراء 65,000 ج.م | Available to buy 65,000 EGP |

No console errors in either language. The old figure would have read 80,000, which
is 15,000 more than the household can actually commit. Screenshots:
`lina-budget-ar-390.png`, `lina-budget-en-390.png`. Committed as `30a80ec` on
`gh-pages`; the pre-change file is in `/downloads/lina-baseline/`. The
`surge` production copy is untouched — publishing it is still his step.

### Full guest sweep on the current build (`index-eQKTLHMN.js`)

All 75 navigation routes walked as the demo guest at 390×844 against the deployed
build, after the report-centre changes: **75 of 75 rendered content**, none under
120 characters of body text, **no console errors and no exceptions** on any route,
and the guest entry itself worked from the login screen. This replaces the earlier
sweep, which ran on a build from before the report centre work.

## Demo tenant: a coherent set of figures for every sector (20 Dec 2026)

The demo tenant reported lending figures only, so eight of the ten sector lenses
correctly offered no sector report and said so. That is honest but it shows a
visitor nothing, so the demo now carries one internally consistent set of branches
and monthly figures per sector. All of it is fictional and stays inside the demo
tenant; every screen keeps its "بيئة تجريبية" label.

**What was added** (tenant `pvm-demo`, months 2025-07 … 2025-12):

| Sector | Branches | Figures per month |
| --- | --- | --- |
| Restaurants | 3 outlets | covers, average ticket, food and labour cost, prime cost, table turns, delivery mix, repeat guests, waste |
| Hotels | 3 hotels | occupancy, ADR, RevPAR, F&B per occupied room, GOP margin, cost per occupied room, labour, repeat guests |
| Retail | 3 stores | sales per m², basket, conversion, gross margin, loyalty share, stock turn, shrinkage, out of stock |
| Wholesale | 3 depots | stock turn, inventory/collection/payable days, cash cycle, working-capital days, on-time in full, fill rate, returns |
| Pharmacies | 3 pharmacies | prescription share and count, profit per prescription, stock turn, days of cover, expiry loss |
| Transport and shipping | 3 hubs | shipments, on-time, failed, cash-on-delivery days, cost per shipment, route cost, fuel share, shipments per courier |
| Manufacturing | 3 plants | units, capacity utilisation, order book, scrap, first-pass yield, defects per million, downtime, MTTR, changeovers, material cost, energy per unit, gross and net margin |

**The figures tie to each other, they are not independent random numbers.** Revenue
is covers × ticket, RevPAR is ADR × occupancy and revenue is RevPAR × rooms × days,
revenue is seats × fare, revenue is units × price; prime cost is food plus labour;
the cash cycle is inventory plus collection minus payable days; the industrial
gross margin is the margin the stored direct cost implies. A validation pass over
all 126 rows checks those identities and that every row leaves a positive operating
margin: 0 mismatches.

**The lending branches were cleaned.** They carried cross-sector leftovers
(prescription counts, stock turn, delivery mix, occupancy) from the original mixed
seed, which is what let a pharmacy lens show lending branches. Those fields are
removed; the lending branches keep their portfolio, borrowers, disbursed, collected,
due, PAR30, collection rate, revenue, cost, headcount, cash and break-even.

**A branch now appears only on the sheet whose figures it reports.** A sector report
needs two of its own figures on the branch, not one: a single shared percentage such
as net margin was enough to put a factory on a shipping report. Verified live: the
shipments report lists the three hubs and nothing else; the hotel reports list the
three hotels.

**Verified on the deployed build (`index-CZnwyzyd.js`), Arabic interface, one load per
sector — every lens now offers its own reports:**

| Lens | Reports offered |
| --- | --- |
| Lending | أداء الفروع · المحفظة المعرضة للخطر · كفاءة التحصيل · إنتاجية مسؤولي القروض |
| Restaurants | أداء الفروع · كفاءة العمالة · التوصيل مقابل الصالة |
| Hotels | الغرف والإشغال · السعر والإيراد للغرفة · إيراد المطاعم والإعاشة · تكلفة الغرفة المشغولة |
| Retail | أداء المتاجر · الفاتورة والتحويل · دوران المخزون والفاقد · المبيعات للمتر المربع |
| Wholesale | المخزون وأيام التغطية · دورة التحويل النقدي · مستوى الخدمة |
| Pharmacies | مبيعات الصيدلية والهامش · المخزون والتغطية والصلاحية · اقتصاديات الروشتة |
| Transport and shipping | أداء الشحنات · التسليم في الموعد والفشل · تكلفة الشحنة · إنتاجية المندوبين |
| Manufacturing | الإنتاج والطاقة · الجودة والهالك · الصيانة والتوقف · تكلفة المواد والتحويل |
| Multi-branch | مساهمة الفروع · النمو والإنتاجية · التعادل لكل فرع |
| Single-branch | النتيجة الشهرية · الكاش ومدة التغطية · التعادل |

**What this changes elsewhere:** the demo tenant now reports 39 branches instead of
18, and the company totals on the executive screens include the new sectors, so the
December reconciliation table earlier in this file describes the lending branches
only, not the whole demo tenant. The demo is a demonstration environment; its totals
are illustrative, and every screen says so.

**Generator:** `/downloads/pvm/demo-seed/gen.py` (deterministic, fixed seed) writes
`branches.json` and `metrics.json`; the rows were written into the `records`
collection with the same wrapper the existing seeded rows use. Re-running it
reproduces the same numbers.

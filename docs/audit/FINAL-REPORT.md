# BSVI professional product audit — consolidated report

20 December 2026 · PVM, Lina, corporate site
Everything below was done against the roadmap in the audit document. Evidence lives
in the repositories and in `docs/audit/PHASE-NOTES.md`; this is the summary.

## PVM — https://bassem-moustafa-eg.github.io/bsvi-demo/

Live build: `index-CZnwyzyd.js`. Repository `bassem-moustafa-eg/bsvi-demo`, branch
`main` (source) and `gh-pages` (the deployed files).

**Stability and trust (Phase 0).** The README no longer describes an encrypted
offline build or an open screen-rendering bug; an architecture note says what is
actually deployed. Row-level security was tested from outside the app, not read off
the policies: nine policies, an anonymous request refused (401), a guest sees 429
rows all in the demo tenant, a guest insert refused, a guest update changes nothing.
The secrets scan is clean; only the publishable key is in the bundle. The invitation
email now goes out in Arabic through Brevo instead of Supabase's English default,
and one real invitation was sent and read back to prove the subject and body; the
"expires after (days)" field now binds.

**Interface (Phase 1).** Navigation follows the role: nine roles, each with the
sections it works in and the screen it opens on, with an assertion test over the map
and every screen still reachable. A bilingual dictionary screen explains each
figure with its formula and its published source. A coverage chip states "10 of 18
branches reporting" before any comparison is made, and names the missing branches.
Loading shows the shape of the screen instead of empty tables.

**Figures (Phase 2).** Every percentage now states its basis: collection rate and
PAR30 are ratios of sums, the rest are labelled as branch means where the base is not
carried in the row. Collection rate was rebuilt as collected ÷ due with the
convention written into the registry. 64 registry rows gained target basis,
weighting field and missing-data behaviour. Two gap metrics were added and marked as
not computable rather than approximated. Three independent paths reconcile the
December figures (10.74m raw, 10.90m through the screen, 17.9% margin), and the
difference is explained, not hidden. PAR30 on the live screen matches the recomputed
5.22%.

**Governance (Phase 3).** Separation of duties is enforced in the database: the
transition function refuses self-review, self-approval, reviewer-approval, wrong
tenant, read-only members and missing reasons by name, and two triggers stop direct
status writes and amount changes on an approved entry. The audit trail holds 371 rows
across every action type.

**Sectors (Phase 5, the code part).** Ten sector packs, each with its own figures,
cost lines, terms, entry types and reports. The report centre no longer offers a
sector report the stored figures cannot fill, every column carries an Arabic and an
English label, four spelling aliases stop real columns being dropped, and the
single-branch pack gained cash-movement and recurring-commitment entry types. A
new acceptance check (`node scripts/check-sectors.mjs`) holds all ten packs to the
same bar: 0 failures.

**The demo now shows every sector.** The demo tenant reported lending figures only,
so eight of the ten sector lenses had nothing of their own to show. It now carries a
fictional, internally consistent set of branches and six months of figures for each
sector — restaurants, hotels, retail, wholesale, pharmacies, transport and shipping,
manufacturing — with revenue tied to covers, occupancy and rate, seats and fare, and
units and price, costs tied to the percentages stored beside them, and a validation
pass over all 126 rows at zero mismatches. The lending branches were cleaned of
cross-sector leftovers, and a branch now appears only on the sheet whose figures it
reports. All ten lenses offer their own reports, verified one by one on the live
build. Every screen keeps its "بيئة تجريبية" label and the demo stays read-only.

**Analyst (Phase 6).** Answers carry the definition, source, period and the limits of
the data they rest on.

## Lina — https://bassem-moustafa-eg.github.io/lina-qaema/ (preview)

Source recovered and kept byte-identical outside the working tree. Three changes,
one concern each, tested at 390×844: an offline bar that says the work is safe on the
device, a profile write that is retried when the connection returns, and a budget
figure that no longer counts committed-but-unpaid purchases as available
(«المتاح للشراء» 65,000 where the old figure said 80,000). The `surge` copy he
publishes from is untouched.

## Corporate site — repository `bassem-moustafa-eg/bsvi-site`

Built from exactly the deployed files and committed as the baseline. The language
switcher was broken on every page: it showed the current language and linked to the
current language, so the Arabic site had no way to reach the English one. Fixed,
along with three over-long English descriptions and a 404 that asked to be indexed.
A smoke test (`node gen/smoke.mjs`) now holds every page to title, description,
canonical, one H1, alt text, resolving links, both language alternates, structured
data that parses, and a sitemap that matches the build: 13 pages, 461 checks, 0
failures. `RELEASE.md` and `ANALYTICS.md` are in the repository.

## What needs him

1. **Nothing on publishing** — the site and Lina are being published by the agent that
   already holds working access, per the instruction on 20 December.
2. **Sector expert review** of the ten dictionaries, and the alert thresholds for each
   sector. A threshold is a business judgement; none were invented.
3. **Content only he can author**: team, clients, case studies, testimonials.

## Not done, and why

- **Lina's two-session offline conflict test.** The environment cannot hold a
  signed-in session that loses the network while a sign-in code is fetched. Recorded
  as not done rather than claimed.
- **Lina's privacy page, account deletion and consent controls.** These state legal
  and product positions that are his to set; the backup export and restore exist.
- **Publishing, in any form.** Not his authority to delegate, and not mine to take.

## A note on deployments

The report-centre and demo-data work went to the live demo in seven pushes across
about forty minutes while the rules for which reports to offer, and which branch
belongs on which sheet, were still being settled, rather than one push per settled
build. The live build is the seventh (`index-CZnwyzyd.js`) and it is the one
verified against all ten lenses. Nothing was left half-deployed.

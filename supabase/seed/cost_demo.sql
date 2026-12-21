-- Demo cost ledger for the Al Waha Trading demo tenant (pvm-demo).
--
-- Anchor: the tenant's reported monthly figures (branch_metrics: revenue,
-- directCost, opex) stay the only source of revenue and cost of sales, as the
-- screens require. The ledger is built to sit beside them and tie out: the
-- branch expense lines of a period add up to that period's reported opex, the
-- head-office pools are a named share of company revenue and are allocated to
-- the branches by a stored rule, and the tax provision is 22.5% of each
-- branch's positive pre-tax profit.
--
-- Re-runnable: every document has a deterministic id and is upserted, so a
-- second run corrects the same rows instead of adding more.

begin;

-- 1. the tenant's own branches and reported months, as the source of truth
create temp table _b on commit drop as
select r.doc_id as bid,
       coalesce(r.data->'data'->>'code', '') as code,
       coalesce(r.data->'data'->>'nameEn', '') as name_en,
       coalesce(r.data->'data'->>'nameAr', '') as name_ar,
       coalesce(r.data->'data'->>'govEn', '') as gov_en,
       coalesce(r.data->'data'->>'govAr', '') as gov_ar,
       coalesce(r.data->'data'->>'managerEn', '') as mgr_en,
       coalesce(r.data->'data'->>'managerAr', '') as mgr_ar,
       greatest(coalesce((r.data->'data'->>'staff')::int, 8), 1) as staff
from public.records r
where r.collection = 'branches' and r.tenant_id = 'pvm-demo';

create temp table _m on commit drop as
select r.data->'data'->>'branchId' as bid,
       r.data->'data'->>'month' as period,
       coalesce((r.data->'data'->>'revenue')::numeric, 0) as revenue,
       coalesce((r.data->'data'->>'directCost')::numeric, 0) as cogs,
       coalesce((r.data->'data'->>'opex')::numeric, 0) as opex
from public.records r
where r.collection = 'branch_metrics' and r.tenant_id = 'pvm-demo'
  and r.data->'data'->>'branchId' is not null;

create temp table _p on commit drop as
select period, sum(revenue) as rev from _m group by period;

-- 2. cost centres: company → governorate → branch, plus head office
insert into public.records (id, collection, doc_id, tenant_id, branch_id, region_id, data, updated_at)
select 'cost_centers:pvm-demo:' || d.doc_id, 'cost_centers', d.doc_id, 'pvm-demo', null, null,
       jsonb_build_object('id', d.doc_id, 'data', d.doc, 'updatedAt', now()), now()
from (
  select 'cc-company' as doc_id,
         jsonb_build_object('id','cc-company','parentId','','code','CC-000','nameEn','Al Waha Trading',
           'nameAr','الواحة للتجارة','type','company','owner','','staff',0,'status','active','depth',0,
           'createdAt', now(), 'demo', true) as doc
  union all
  select 'cc-head-office',
         jsonb_build_object('id','cc-head-office','parentId','cc-company','code','CC-100','nameEn','Head office',
           'nameAr','المقر الرئيسي','type','head-office','owner','','staff',24,'status','active','depth',1,
           'createdAt', now(), 'demo', true)
  union all
  select 'cc-region-' || g.n,
         jsonb_build_object('id','cc-region-' || g.n,'parentId','cc-company','code','CC-R-' || lpad(g.n::text,2,'0'),
           'nameEn', g.gov_en || ' region','nameAr', coalesce(nullif(g.gov_ar,''), g.gov_en) || ' — منطقة',
           'type','region','owner','','staff',0,'status','active','depth',1,'createdAt', now(), 'demo', true)
  from (select row_number() over (order by gov_en) as n, gov_en, gov_ar from (select distinct gov_en, gov_ar from _b where gov_en <> '') g0) g
  union all
  select 'cc-branch-' || b.bid,
         jsonb_build_object('id','cc-branch-' || b.bid,'parentId','cc-region-' || g.n,'code','CC-B-' || lpad(g.n::text,2,'0') || '-' || b.code,
           'nameEn', b.name_en,'nameAr', b.name_ar,'type','branch','owner', b.mgr_en,'ownerAr', b.mgr_ar,
           'staff', b.staff,'status','active','depth',2,'branchId', b.bid,'createdAt', now(), 'demo', true)
  from _b b
  join (select row_number() over (order by gov_en) as n, gov_en from (select distinct gov_en from _b where gov_en <> '') q) g
    on g.gov_en = b.gov_en
) d
on conflict (id) do update set data = excluded.data, updated_at = now();

-- 3. branch expense lines: the reported opex of the month, split by nature
create temp table _cat on commit drop as
select * from (values
  ('salaries-fixed','fixed','fixed','branch','expense',0.450::numeric,0::numeric),
  ('rent-branch','fixed','fixed','branch','expense',0.100,0),
  ('social-insurance','fixed','fixed','branch','expense',0.080,0),
  ('depreciation','fixed','fixed','branch','expense',0.070,0),
  ('security','fixed','fixed','branch','expense',0.040,0),
  ('utilities-fixed','fixed','fixed','branch','expense',0.035,0),
  ('maintenance-periodic','fixed','fixed','branch','expense',0.030,0),
  ('telecoms','other','fixed','branch','expense',0.030,0),
  ('travel-accommodation','other','variable','branch','expense',0.030,0),
  ('equipment-maintenance','other','variable','branch','expense',0.030,0),
  ('licences','fixed','fixed','branch','expense',0.020,0),
  ('cleaning','other','variable','branch','expense',0.020,0),
  ('office-supplies','variable','variable','branch','expense',0.020,0),
  ('hospitality','other','variable','branch','expense',0.015,0),
  ('commissions','variable','variable','branch','expense',0,0.012),
  ('incentives','variable','variable','branch','expense',0,0.010),
  ('operating-supplies','variable','variable','branch','expense',0,0.006),
  ('bank-commissions','finance','variable','branch','finance',0,0.0025)
) as t(category_id, grp, behavior, place, kind, of_fixed, of_rev);

create temp table _branch_rows on commit drop as
select m.bid, m.period, c.category_id, c.grp, c.behavior, c.place, c.kind,
       round(
         c.of_rev * m.revenue
         + c.of_fixed * (greatest(m.opex - 0.0305 * m.revenue, 0) / (select sum(of_fixed) from _cat))
       , 2) as amount
from _m m cross join _cat c;

insert into public.records (id, collection, doc_id, tenant_id, branch_id, region_id, data, updated_at)
select 'expense_transactions:pvm-demo:' || d.doc_id, 'expense_transactions', d.doc_id, 'pvm-demo', d.bid, null,
       jsonb_build_object('id', d.doc_id, 'data', d.doc, 'updatedAt', now()), now()
from (
  select 'bex-' || r.bid || '-' || r.period || '-' || r.category_id as doc_id,
         r.bid,
         jsonb_build_object(
           'id', 'bex-' || r.bid || '-' || r.period || '-' || r.category_id,
           'ref', 'BEX-' || lpad((abs(hashtext('bex-' || r.bid || '-' || r.period || '-' || r.category_id)) % 100000)::text, 5, '0'),
           'date', (r.period || '-28')::date::text,
           'period', r.period,
           'scope', 'branch',
           'branchId', r.bid,
           'costCenterId', 'cc-branch-' || r.bid,
           'categoryId', r.category_id,
           'group', r.grp,
           'behavior', r.behavior,
           'place', r.place,
           'kind', r.kind,
           'currency', 'EGP',
           'amountBeforeTax', r.amount,
           'taxAmount', 0,
           'grossAmount', r.amount,
           'allocatable', false,
           'status', case
             when r.period = (select max(period) from _m) and abs(hashtext('st-' || r.bid || r.category_id)) % 23 = 0 then 'draft'
             when r.period = (select max(period) from _m) and abs(hashtext('st-' || r.bid || r.category_id)) % 17 = 0 then 'returned'
             when r.period = (select max(period) from _m) and abs(hashtext('st-' || r.bid || r.category_id)) % 7 = 0 then 'submitted'
             else 'posted' end,
           'createdBy', 'seed-demo',
           'createdByNameEn', 'Demo seed',
           'createdByNameAr', 'تهيئة العرض',
           'createdAt', now(),
           'updatedAt', now(),
           'version', 1,
           'demo', true,
           'history', jsonb_build_array(jsonb_build_object('action','posted','by','seed-demo',
             'byNameEn','Demo seed','byNameAr','تهيئة العرض','at', now()))
         ) as doc
  from _branch_rows r
  where r.amount > 0
) d
on conflict (id) do update set data = excluded.data, updated_at = now();
-- 4. head-office expense lines: a named share of company revenue, pooled
create temp table _cent on commit drop as
select * from (values
  ('rent-ho','fixed','fixed','central','expense',0.0060::numeric,'central-fixed'),
  ('salaries-central','fixed','fixed','central','expense',0.0220,'central-people'),
  ('subscriptions','fixed','fixed','central','expense',0.0030,'central-fixed'),
  ('systems','fixed','fixed','central','expense',0.0040,'central-fixed'),
  ('asset-insurance','fixed','fixed','central','expense',0.0020,'central-fixed'),
  ('inter-branch','variable','variable','central','expense',0.0040,'central-people'),
  ('fx-difference','finance','variable','corporate','finance',0.0015,null)
) as t(category_id, grp, behavior, place, kind, pct, pool);

create temp table _central_rows on commit drop as
select 'cex-' || c.category_id || '-' || p.period as doc_id,
       p.period, c.category_id, c.grp, c.behavior, c.place, c.kind, c.pool,
       round(c.pct * p.rev, 2) as amount
from _p p cross join _cent c;

insert into public.records (id, collection, doc_id, tenant_id, branch_id, region_id, data, updated_at)
select 'expense_transactions:pvm-demo:' || d.doc_id, 'expense_transactions', d.doc_id, 'pvm-demo', null, null,
       jsonb_build_object('id', d.doc_id, 'data', d.doc, 'updatedAt', now()), now()
from (
  select c.doc_id,
         jsonb_build_object(
           'id', c.doc_id,
           'ref', 'CEX-' || lpad((abs(hashtext(c.doc_id)) % 100000)::text, 5, '0'),
           'date', (c.period || '-28')::date::text,
           'period', c.period,
           'scope', 'central',
           'branchId', null,
           'costCenterId', 'cc-head-office',
           'categoryId', c.category_id,
           'group', c.grp,
           'behavior', c.behavior,
           'place', c.place,
           'kind', c.kind,
           'currency', 'EGP',
           'amountBeforeTax', c.amount,
           'taxAmount', 0,
           'grossAmount', c.amount,
           'allocatable', c.pool is not null,
           'poolId', case when c.pool is null then null else 'pool-' || c.pool || '-' || c.period end,
           'status', 'posted',
           'createdBy', 'seed-demo',
           'createdByNameEn', 'Demo seed',
           'createdByNameAr', 'تهيئة العرض',
           'createdAt', now(),
           'updatedAt', now(),
           'version', 1,
           'demo', true,
           'history', jsonb_build_array(jsonb_build_object('action','posted','by','seed-demo',
             'byNameEn','Demo seed','byNameAr','تهيئة العرض','at', now()))
         ) as doc
  from _central_rows c
) d
on conflict (id) do update set data = excluded.data, updated_at = now();

-- 5. the two allocation rules the head-office pools run under
insert into public.records (id, collection, doc_id, tenant_id, branch_id, region_id, data, updated_at)
select 'allocation_rules:pvm-demo:' || d.doc_id, 'allocation_rules', d.doc_id, 'pvm-demo', null, null,
       jsonb_build_object('id', d.doc_id, 'data', d.doc, 'updatedAt', now()), now()
from (values
  ('rule-central-fixed', jsonb_build_object('id','rule-central-fixed','nameEn','Head office fixed pool',
    'nameAr','الوعاء الثابت للمقر','driver','revenue','method','proportional','pool','central-fixed',
    'categoryIds', jsonb_build_array('rent-ho','subscriptions','systems','asset-insurance'),
    'version',1,'effectiveFrom','2025-07-01','status','active','createdBy','seed-demo','createdAt', now(),
    'updatedAt', now(),'demo', true)),
  ('rule-central-people', jsonb_build_object('id','rule-central-people','nameEn','Head office people pool',
    'nameAr','وعاء العاملين في المقر','driver','headcount','method','proportional','pool','central-people',
    'categoryIds', jsonb_build_array('salaries-central','inter-branch'),
    'version',1,'effectiveFrom','2025-07-01','status','active','createdBy','seed-demo','createdAt', now(),
    'updatedAt', now(),'demo', true))
) as d(doc_id, doc)
on conflict (id) do update set data = excluded.data, updated_at = now();

-- 6. the applied runs: each pool spread over the branches by its stored driver
create temp table _alloc on commit drop as
with pools as (
  select c.period, c.pool, sum(c.amount) as pool_amount,
         jsonb_agg(c.doc_id order by c.category_id) as entries
  from _central_rows c where c.pool is not null group by 1, 2
), staff as (
  select m.period, sum(b.staff)::numeric as total_staff
  from _m m join _b b on b.bid = m.bid group by 1
)
select pl.period, pl.pool, pl.pool_amount, pl.entries, m.bid,
       case when pl.pool = 'central-fixed'
            then round(pl.pool_amount * (m.revenue / p.rev), 2)
            else round(pl.pool_amount * (b.staff::numeric / s.total_staff), 2) end as amount,
       case when pl.pool = 'central-fixed' then round(m.revenue, 2) else b.staff::numeric end as driver_value,
       case when pl.pool = 'central-fixed' then 'rule-central-fixed' else 'rule-central-people' end as rule_id
from pools pl
join _m m on m.period = pl.period
join _b b on b.bid = m.bid
join _p p on p.period = pl.period
join staff s on s.period = pl.period;

insert into public.records (id, collection, doc_id, tenant_id, branch_id, region_id, data, updated_at)
select 'allocation_runs:pvm-demo:' || d.doc_id, 'allocation_runs', d.doc_id, 'pvm-demo', null, null,
       jsonb_build_object('id', d.doc_id, 'data', d.doc, 'updatedAt', now()), now()
from (
  select 'run-' || a.period || '-' || a.rule_id as doc_id,
         jsonb_build_object(
           'id', 'run-' || a.period || '-' || a.rule_id,
           'period', a.period,
           'ruleId', a.rule_id,
           'ruleNameEn', case when a.rule_id = 'rule-central-fixed' then 'Head office fixed pool' else 'Head office people pool' end,
           'ruleNameAr', case when a.rule_id = 'rule-central-fixed' then 'الوعاء الثابت للمقر' else 'وعاء العاملين في المقر' end,
           'ruleVersion', 1,
           'driver', case when a.rule_id = 'rule-central-fixed' then 'revenue' else 'headcount' end,
           'poolId', 'pool-' || a.pool || '-' || a.period,
           'poolAmount', a.pool_amount,
           'poolEntries', a.entries,
           'drivers', jsonb_object_agg(a.bid, a.driver_value),
           'results', jsonb_object_agg(a.bid, a.amount),
           'allocated', round(sum(a.amount), 2),
           'unallocated', round(a.pool_amount - sum(a.amount), 2),
           'unknownBranches', jsonb_build_array(),
           'reason', 'Seeded demo run: the pool spread over the branches by the rule''s own driver',
           'status', 'applied',
           'createdBy', 'seed-demo',
           'createdAt', now(),
           'demo', true
         ) as doc
  from _alloc a
  group by a.period, a.rule_id, a.pool, a.pool_amount, a.entries
) d
on conflict (id) do update set data = excluded.data, updated_at = now();
-- 7. budgets for the three months that carry them
insert into public.records (id, collection, doc_id, tenant_id, branch_id, region_id, data, updated_at)
select 'cost_budgets:pvm-demo:' || d.doc_id, 'cost_budgets', d.doc_id, 'pvm-demo', d.bid, null,
       jsonb_build_object('id', d.doc_id, 'data', d.doc, 'updatedAt', now()), now()
from (
  select 'bud-' || r.period || '-' || r.bid || '-' || r.category_id as doc_id,
         r.bid,
         jsonb_build_object('id', 'bud-' || r.period || '-' || r.bid || '-' || r.category_id,
           'period', r.period, 'branchId', r.bid, 'categoryId', r.category_id,
           'amount', round(r.amount * (0.94 + (abs(hashtext(r.bid || r.category_id || r.period)) % 13)::numeric / 100), 2),
           'createdBy', 'seed-demo', 'updatedAt', now(), 'demo', true) as doc
  from _branch_rows r
  where r.period >= '2025-10' and r.category_id in ('salaries-fixed', 'rent-branch', 'commissions')
) d
on conflict (id) do update set data = excluded.data, updated_at = now();

-- 8. tax: 22.5% of each branch's positive pre-tax profit, and the company filing
create temp table _tax on commit drop as
with be as (select bid, period, sum(amount) as exp from _branch_rows group by 1, 2),
     al as (select period, bid, sum(amount) as alloc from _alloc group by 1, 2)
select m.period, m.bid,
       round(0.225 * greatest(m.revenue - m.cogs - coalesce(be.exp, 0) - coalesce(al.alloc, 0), 0), 2) as amount
from _m m
left join be on be.bid = m.bid and be.period = m.period
left join al on al.bid = m.bid and al.period = m.period
where m.period <= '2025-11';

insert into public.records (id, collection, doc_id, tenant_id, branch_id, region_id, data, updated_at)
select 'tax_positions:pvm-demo:' || d.doc_id, 'tax_positions', d.doc_id, 'pvm-demo', d.branch_id, null,
       jsonb_build_object('id', d.doc_id, 'data', d.doc, 'updatedAt', now()), now()
from (
  select 'tax-' || t.period || '-attributed-' || t.bid as doc_id, t.bid as branch_id,
         jsonb_build_object('id', 'tax-' || t.period || '-attributed-' || t.bid, 'period', t.period,
           'branchId', t.bid, 'kind', 'attributed-provision', 'amount', t.amount, 'paidAmount', 0,
           'note', 'Seeded demo provision at 22.5% of the branch''s positive pre-tax profit',
           'createdBy', 'seed-demo', 'updatedAt', now(), 'demo', true) as doc
  from _tax t where t.amount > 0
  union all
  select 'tax-' || s.period || '-corporate', null,
         jsonb_build_object('id', 'tax-' || s.period || '-corporate', 'period', s.period,
           'branchId', null, 'kind', 'corporate-income', 'amount', s.total,
           'paidAmount', round(s.total * 0.9, 2), 'document', 'ETA-' || s.period,
           'note', 'Seeded demo filing: the sum of the branch provisions of the period',
           'createdBy', 'seed-demo', 'updatedAt', now(), 'demo', true)
  from (select period, round(sum(amount), 2) as total from _tax group by period) s
) d
on conflict (id) do update set data = excluded.data, updated_at = now();

-- 9. standing monthly costs that have not been posted yet
insert into public.records (id, collection, doc_id, tenant_id, branch_id, region_id, data, updated_at)
select 'recurring_expenses:pvm-demo:' || d.doc_id, 'recurring_expenses', d.doc_id, 'pvm-demo', null, null,
       jsonb_build_object('id', d.doc_id, 'data', d.doc, 'updatedAt', now()), now()
from (values
  ('rec-01', jsonb_build_object('id','rec-01','nameEn','Head office rent','nameAr','إيجار المقر الرئيسي',
    'amount', 265000, 'categoryId','rent-ho','scope','central','branchId',null,'costCenterId','cc-head-office',
    'frequency','monthly','startDate','2025-07-01','nextDue','2026-01-01','vendor','Misr Real Estate',
    'status','active','createdBy','seed-demo','updatedAt', now(),'demo', true)),
  ('rec-02', jsonb_build_object('id','rec-02','nameEn','Core banking system subscription','nameAr','اشتراك نظام المعلومات',
    'amount', 148000, 'categoryId','systems','scope','central','branchId',null,'costCenterId','cc-head-office',
    'frequency','monthly','startDate','2025-07-01','nextDue','2026-01-01','vendor','Nile Systems',
    'status','active','createdBy','seed-demo','updatedAt', now(),'demo', true)),
  ('rec-03', jsonb_build_object('id','rec-03','nameEn','Portfolio insurance','nameAr','تأمين المحفظة والأصول',
    'amount', 96000, 'categoryId','asset-insurance','scope','central','branchId',null,'costCenterId','cc-head-office',
    'frequency','quarterly','startDate','2025-07-01','nextDue','2026-01-01','vendor','Delta Insurance',
    'status','active','createdBy','seed-demo','updatedAt', now(),'demo', true)),
  ('rec-04', jsonb_build_object('id','rec-04','nameEn','Guard contract, Cairo branches','nameAr','عقد الحراسة لفروع القاهرة',
    'amount', 42000, 'categoryId','security','scope','branch','branchId','cai-nasr','costCenterId','cc-branch-cai-nasr',
    'frequency','monthly','startDate','2025-07-01','nextDue','2026-01-01','vendor','Aman Guarding',
    'status','active','createdBy','seed-demo','updatedAt', now(),'demo', true)),
  ('rec-05', jsonb_build_object('id','rec-05','nameEn','Cleaning contract','nameAr','عقد النظافة',
    'amount', 18500, 'categoryId','cleaning','scope','branch','branchId','alx-sidi','costCenterId','cc-branch-alx-sidi',
    'frequency','monthly','startDate','2025-07-01','nextDue','2026-01-01','vendor','Nile Cleaning',
    'status','active','createdBy','seed-demo','updatedAt', now(),'demo', true)),
  ('rec-06', jsonb_build_object('id','rec-06','nameEn','Branch licences renewal','nameAr','تجديد تراخيص الفروع',
    'amount', 63000, 'categoryId','licences','scope','central','branchId',null,'costCenterId','cc-head-office',
    'frequency','annual','startDate','2025-07-01','nextDue','2026-07-01','vendor','Governorate offices',
    'status','active','createdBy','seed-demo','updatedAt', now(),'demo', true)),
  ('rec-07', jsonb_build_object('id','rec-07','nameEn','Telecoms and internet','nameAr','الاتصالات والإنترنت',
    'amount', 31500, 'categoryId','telecoms','scope','central','branchId',null,'costCenterId','cc-head-office',
    'frequency','monthly','startDate','2025-07-01','nextDue','2026-01-01','vendor','Telecom Egypt',
    'status','active','createdBy','seed-demo','updatedAt', now(),'demo', true)),
  ('rec-08', jsonb_build_object('id','rec-08','nameEn','Equipment maintenance contract','nameAr','عقد صيانة الأجهزة',
    'amount', 27500, 'categoryId','maintenance-periodic','scope','central','branchId',null,'costCenterId','cc-head-office',
    'frequency','monthly','startDate','2025-07-01','nextDue','2026-01-01','vendor','Techno Service',
    'status','active','createdBy','seed-demo','updatedAt', now(),'demo', true))
) as d(doc_id, doc)
on conflict (id) do update set data = excluded.data, updated_at = now();

-- 10. the periods that are already closed, with the snapshot they closed on
create temp table _snap on commit drop as
with be as (select period, sum(amount) as exp from _branch_rows group by 1),
     al as (select period, sum(amount) as alloc from _alloc group by 1),
     fx as (select period, sum(amount) as fx from _central_rows where pool is null group by 1),
     cg as (select period, sum(cogs) as cogs from _m group by 1)
select p.period, round(p.rev, 2) as net_revenue, round(coalesce(cg.cogs, 0), 2) as cogs,
       round(coalesce(be.exp, 0), 2) as branch_exp, round(coalesce(al.alloc, 0), 2) as alloc,
       round(coalesce(fx.fx, 0), 2) as fx
from _p p
left join be on be.period = p.period
left join al on al.period = p.period
left join fx on fx.period = p.period
left join cg on cg.period = p.period;

insert into public.records (id, collection, doc_id, tenant_id, branch_id, region_id, data, updated_at)
select 'profit_periods:pvm-demo:' || d.doc_id, 'profit_periods', d.doc_id, 'pvm-demo', null, null,
       jsonb_build_object('id', d.doc_id, 'data', d.doc, 'updatedAt', now()), now()
from (
  select s.period as doc_id,
         jsonb_build_object('id', s.period, 'period', s.period,
           'status', case when s.period <= '2025-10' then 'closed' else 'open' end,
           'checklist', case when s.period <= '2025-10' then
             jsonb_build_object('revenue',true,'expenses',true,'mapping',true,'accruals',true,'allocation',true,
               'unallocated',true,'balances',true,'tax',true,'reconciliation',true,'approval',true,'close',true,'snapshot',true)
           else jsonb_build_object('revenue',true,'expenses',true,'mapping',true,'accruals',false,'allocation',true,
               'unallocated',true,'balances',false,'tax',false,'reconciliation',false,'approval',false,'close',false,'snapshot',false) end,
           'closedAt', case when s.period <= '2025-10' then (s.period || '-30T18:00:00Z')::timestamptz else null end,
           'snapshot', case when s.period <= '2025-10' then jsonb_build_object(
             'netRevenue', s.net_revenue,
             'grossProfit', round(s.net_revenue - s.cogs, 2),
             'operatingProfit', round(s.net_revenue - s.cogs - s.branch_exp - s.alloc, 2),
             'netProfit', round(s.net_revenue - s.cogs - s.branch_exp - s.alloc - s.fx, 2),
             'branches', (select count(distinct bid) from _m where period = s.period),
             'takenAt', (s.period || '-30T18:00:00Z')::timestamptz) else null end,
           'createdBy', 'seed-demo', 'createdAt', now(), 'updatedAt', now(), 'demo', true) as doc
  from _snap s
) d
on conflict (id) do update set data = excluded.data, updated_at = now();

-- 11. the check: the ledger ties to the reported figures, or this says how far off it is
with be as (
  select r.data->'data'->>'period' as period, sum((r.data->'data'->>'grossAmount')::numeric) as exp
  from public.records r
  where r.tenant_id = 'pvm-demo' and r.collection = 'expense_transactions'
    and r.data->'data'->>'scope' = 'branch'
  group by 1
), op as (select period, sum(opex) as opex from _m group by 1)
select jsonb_pretty(jsonb_build_object(
  'counts', (select jsonb_object_agg(collection, n) from (
     select collection, count(*) n from public.records
     where tenant_id = 'pvm-demo' and collection in ('cost_centers','expense_transactions','allocation_rules',
       'allocation_runs','cost_budgets','tax_positions','recurring_expenses','profit_periods')
     group by 1) q),
  'branchExpenseVsOpex', (select jsonb_agg(jsonb_build_object('period', op.period, 'ledger', round(be.exp, 2),
       'reported', round(op.opex, 2), 'difference', round(be.exp - op.opex, 2)) order by op.period)
     from op join be on be.period = op.period),
  'poolsVsRuns', (select jsonb_agg(jsonb_build_object('period', x.period, 'rule', x.rule_id,
       'pool', x.pool, 'allocated', x.allocated, 'difference', round(x.pool - x.allocated, 2)) order by x.period, x.rule_id)
     from (
       select r.data->'data'->>'period' as period, r.data->'data'->>'ruleId' as rule_id,
              (r.data->'data'->>'poolAmount')::numeric as pool,
              (r.data->'data'->>'allocated')::numeric as allocated
       from public.records r
       where r.tenant_id = 'pvm-demo' and r.collection = 'allocation_runs') x)
));

commit;

import React, { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Badge, Empty, Grid, Kpi, PageIntro, Panel } from '../components/Ui'
import { useLocale } from '../i18n/LocaleProvider'
import { useData } from '../data/DataProvider'
import { useLiveShared } from '../lib/useLive'
import { useMonthSource } from '../data/monthSource'
import MonthSourceNote from '../components/MonthSourceNote'
import { PrintButton, PrintHead, shortSource, usePrintMeta, useTenantName } from '../components/Print'

/**
 * The monthly figure, computed from approved entries only.
 *
 * The rule this screen enforces, and prints: a financial entry counts in the
 * month only once it is approved or posted. Draft, submitted, under review,
 * returned and rejected entries are listed and totalled separately, so the
 * reader can see exactly what is excluded and why the figure will move when an
 * entry is approved.
 *
 * The imported history (branch_metrics) is shown beside the computed figure and
 * labelled as imported, never mixed into it.
 */
const COUNTS = ['approved', 'posted']

export default function Rollup() {
  const { t, fmt, pick } = useLocale()
  const { branches, month, months, setMonth } = useData()
  const q = useLiveShared('financial_entries', { limit: 1000 })
  const src = useMonthSource()
  const entries = useMemo(() => (q.data || []).filter((e) => !month || e.period === month), [q.data, month])

  const nameById = useMemo(() => {
    const map = new Map()
    for (const b of branches || []) {
      const label = pick(b, 'name') || b.nameEn || b.nameAr || b.name || ''
      map.set(b.id, label)
      map.set(String(b.id).replace(/^branches:/, ''), label)
    }
    return map
  }, [branches])

  const model = useMemo(() => {
    const counted = entries.filter((e) => COUNTS.includes(String(e.status || '').toLowerCase()))
    const excluded = entries.filter((e) => !COUNTS.includes(String(e.status || '').toLowerCase()))
    const amount = (e) => (Number.isFinite(+e.reportingAmount) ? +e.reportingAmount : Number.isFinite(+e.netAmount) ? +e.netAmount : 0)
    const byType = (rows, type) => rows.filter((e) => String(e.type || '').toLowerCase() === type).reduce((a, e) => a + amount(e), 0)

    const revenue = byType(counted, 'revenue')
    const expense = byType(counted, 'expense')
    const capex = byType(counted, 'capex')

    const perBranch = new Map()
    for (const e of entries) {
      const key = String(e.branchId || '—')
      if (!perBranch.has(key)) perBranch.set(key, { key, counted: 0, revenue: 0, cost: 0, excluded: 0, excludedValue: 0 })
      const row = perBranch.get(key)
      const isCounted = COUNTS.includes(String(e.status || '').toLowerCase())
      if (isCounted) {
        row.counted += 1
        const type = String(e.type || '').toLowerCase()
        if (type === 'revenue') row.revenue += amount(e)
        else if (type === 'expense' || type === 'capex') row.cost += amount(e)
      } else {
        row.excluded += 1
        row.excludedValue += amount(e)
      }
    }
    const rows = [...perBranch.values()].map((r) => ({
      ...r,
      name: nameById.get(r.key) || nameById.get(`branches:${r.key}`) || null,
      profit: r.revenue - r.cost,
    })).sort((a, b) => b.profit - a.profit)

    // A branch with no approved entry in the month is still shown, with its
    // imported history, marked so the fallback cannot pass for a derived figure.
    const importedOnly = (src.infoFor(month).imported || [])
      .filter((r) => !perBranch.has(r.id))
      .map((r) => ({
        key: r.id,
        name: pick(r, 'name') || r.id,
        counted: 0,
        revenue: r.revenue,
        cost: r.cost,
        profit: r.profit,
        excluded: 0,
        excludedValue: 0,
        imported: true,
      }))
    const unmatched = rows.filter((r) => !r.name)
    const waiting = excluded
      .filter((e) => String(e.status || '').toLowerCase() === 'pending_approval')
      .map((e) => {
        const key = String(e.branchId || '')
        const row = rows.find((r) => r.key === key)
        return { ...e, branchName: row ? row.name : null }
      })
      .sort((a, b) => amount(b) - amount(a))
    return { counted, excluded, revenue, expense, capex, profit: revenue - expense - capex, rows: [...rows, ...importedOnly], unmatched, amount, waiting, importedCount: importedOnly.length }
  }, [entries, nameById, src])

  // The sheet says what it is: company, report, month, where the month's figures
  // came from, and how many entries were counted against excluded.
  const printTenant = useTenantName()
  const printPeriod = month ? fmt.monthLabel(month) : ''
  const printSource = [
    shortSource(src.infoFor(month), { t, fmt }),
    t('roll.kpi.counted', { n: fmt.num(model.counted.length) }),
  ]
    .filter(Boolean)
    .join(' · ')
  usePrintMeta({ head: `${printTenant} · ${t('roll.title')}`, period: printPeriod, source: printSource })

  return (
    <div className="rise">
      <PageIntro title={t('roll.title')} subtitle={t('roll.sub')}>
        <PrintButton />
        <select className="input" value={month || ''} onChange={(e) => setMonth(e.target.value)} aria-label={t('common.period')}>
          {(months || []).map((m) => (
            <option key={m} value={m}>{fmt.monthLabel(m)}</option>
          ))}
        </select>
      </PageIntro>

      <PrintHead tenant={printTenant} title={t('roll.title')} period={printPeriod} />
      <MonthSourceNote info={src.infoFor(month)} className="mt-3" />

      <Grid cols={4}>
        <Kpi label={t('roll.kpi.revenue')} value={fmt.money(model.revenue)} tone="neutral" hint={t('roll.kpi.counted', { n: model.counted.length })} />
        <Kpi label={t('roll.kpi.cost')} value={fmt.money(model.expense + model.capex)} tone="neutral" hint={t('roll.kpi.costHint')} />
        <Kpi label={t('roll.kpi.profit')} value={fmt.money(model.profit)} tone={model.profit >= 0 ? 'pos' : 'neg'} hint={t('roll.kpi.profitHint')} />
        <Kpi label={t('roll.kpi.excluded')} value={fmt.money(model.excluded.reduce((a, e) => a + model.amount(e), 0))} tone={model.excluded.length ? 'warn' : 'pos'} hint={t('roll.kpi.excludedHint', { n: model.excluded.length })} />
      </Grid>


      {model.waiting.length > 0 && (
        <div className="mt-4 rounded-xl border border-[var(--line)] bg-[var(--surface-2,rgba(0,0,0,0.02))] px-3 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[12.5px] leading-relaxed text-[var(--ink)]">
              {model.waiting.length === 1
                ? t('roll.wait.one', {
                    ref: model.waiting[0].ref || model.waiting[0].id,
                    amount: fmt.money(model.amount(model.waiting[0])),
                    branch: model.waiting[0].branchName || model.waiting[0].branchId || '',
                  })
                : t('roll.wait.many', {
                    n: model.waiting.length,
                    ref: model.waiting[0].ref || model.waiting[0].id,
                    amount: fmt.money(model.amount(model.waiting[0])),
                  })}
            </p>
            <Link to="/finance/approvals" className="btn !h-7 !text-[11px] whitespace-nowrap">
              {t('roll.wait.link')}
            </Link>
          </div>
        </div>
      )}

      <Panel className="mt-4" title={t('roll.table.title')} hint={t('roll.table.hint')}>
        {model.rows.length === 0 ? (
          <Empty title={t('roll.empty')} hint={t('roll.emptyHint')} />
        ) : (
          <div className="overflow-auto">
            <table className="w-full text-[12px]">
              <thead>
                <tr className="text-[var(--muted)] text-[11px] uppercase tracking-wide">
                  <th className="text-start py-2">{t('roll.col.branch')}</th>
                  <th className="text-end py-2">{t('roll.col.counted')}</th>
                  <th className="text-end py-2">{t('roll.col.revenue')}</th>
                  <th className="text-end py-2">{t('roll.col.cost')}</th>
                  <th className="text-end py-2">{t('roll.col.profit')}</th>
                  <th className="text-end py-2">{t('roll.col.excluded')}</th>
                  <th className="text-end py-2">{t('roll.col.excludedValue')}</th>
                </tr>
              </thead>
              <tbody>
                {model.rows.map((r) => (
                  <tr key={r.key} className="border-t border-[var(--line)]">
                    <td className="py-2">
                      {r.imported && <Badge tone="info">{t('roll.imported')}</Badge>}{' '}
                      {r.name || (
                        <span className="inline-flex items-center gap-2">
                          <span className="text-[var(--muted)]">{r.key}</span>
                          <Badge tone="warn">{t('roll.unmatched')}</Badge>
                        </span>
                      )}
                    </td>
                    <td className="py-2 text-end tabular-nums">{fmt.num(r.counted)}</td>
                    <td className={`py-2 text-end tabular-nums ${r.imported ? 'text-[var(--muted)]' : ''}`}>{fmt.money(r.revenue)}</td>
                    <td className={`py-2 text-end tabular-nums ${r.imported ? 'text-[var(--muted)]' : ''}`}>{fmt.money(r.cost)}</td>
                    <td className={`py-2 text-end tabular-nums ${r.imported ? 'text-[var(--muted)]' : ''}`}>{fmt.money(r.profit)}</td>
                    <td className="py-2 text-end tabular-nums">{fmt.num(r.excluded)}</td>
                    <td className="py-2 text-end tabular-nums text-[var(--muted)]">{fmt.money(r.excludedValue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <p className="mt-2 text-[11.5px] leading-relaxed text-[var(--muted)]">
        {t('roll.subset2', {
          shown: model.rows.length,
          total: (branches || []).length,
          derived: model.rows.length - model.importedCount,
          imported: model.importedCount,
        })}
      </p>

      <Panel className="mt-4" title={t('roll.note.title')}>
        <p className="text-[12px] leading-relaxed text-[var(--muted)]">{t('roll.note.body')}</p>
        {model.unmatched.length > 0 && (
          <p className="text-[12px] leading-relaxed text-[var(--warn)] mt-2">
            {t('roll.note.unmatched', { n: model.unmatched.length })}
          </p>
        )}
      </Panel>
    </div>
  )
}

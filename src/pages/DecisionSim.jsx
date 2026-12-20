import React, { useMemo, useState } from 'react'
import { Badge, Empty, Grid, Kpi, PageIntro, Panel } from '../components/Ui'
import MonthSourceNote from '../components/MonthSourceNote'
import { Field, Select } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { useData } from '../data/DataProvider'
import { useSector, useTerm } from '../data/SectorProvider'
import { branchRollup, prevMonth } from '../data/analytics'
import { useMonthSource } from '../data/monthSource'
import { sectorScore } from '../data/sectorAnalytics'
import { useLiveShared } from '../lib/useLive'

/**
 * What-if on the tenant's own numbers.
 *
 * Every step is arithmetic on figures this branch already stored, and the
 * screen prints the arithmetic. Nothing here is a forecast, a recommendation or
 * a model of the business: it answers "if price, volume, input cost and
 * headcount moved by this much, what happens to the same month's profit and to
 * the sector score computed from the same registry".
 *
 * Score movement uses the sector's own metric registry and thresholds. Only the
 * metrics these four drivers actually move are recalculated; the screen names
 * which ones it recalculated and which it held at the stored value.
 */
const DRIVERS = ['price', 'volume', 'input', 'headcount']

const PRESETS = [
  { id: 'priceUp', en: 'Price up 5%, volume down 2%', ar: 'سعر +5٪ وحجم −2٪', v: { price: 5, volume: -2, input: 0, headcount: 0 } },
  { id: 'inputShock', en: 'Input cost up 10%, nothing else', ar: 'تكلفة المدخلات +10٪ من غير أي تغيير تاني', v: { price: 0, volume: 0, input: 10, headcount: 0 } },
  { id: 'grow', en: 'Volume up 8% with 2 more heads', ar: 'حجم +8٪ مع ٢ موظفين زيادة', v: { price: 0, volume: 8, input: 0, headcount: 8 } },
]

const PRICE_IDS = /(ticket|adr|revpar|yield|price|basket|revenue_per)/
const VOLUME_IDS = /(covers|shipments|disburs|portfolio|active_|clients|guests|members|occupancy|conversion|class_fill|table_turns)/
const COST_PCT_IDS = /(food_cost|labour|prime_cost|cpor|cost_per|cost_to|fuel_pct|waste_pct|shrinkage)/
const HEAD_IDS = /(labour|cost_per_member|cost_per_shipment|cost_per_loan|productivity)/

export default function DecisionSim() {
  const { t, fmt, pick } = useLocale()
  const { branches, metrics, months, month, setMonth } = useData()
  const src = useMonthSource()
  const { sector } = useSector()
  const branchWordOne = useTerm('branch', t('common.branch'))
  const q = useLiveShared('financial_entries', { limit: 1000 })

  const [scopeId, setScopeId] = useState('')
  const [d, setD] = useState({ price: 0, volume: 0, input: 0, headcount: 0 })

  const rows = useMemo(() => (month ? src.rowsFor(month) : []), [branches, metrics, month, src])
  const row = rows.find((r) => r.id === scopeId) || rows[0] || null

  const costSplit = useMemo(() => {
    if (!row || !month) return null
    const mine = (q.data || []).filter(
      (e) => String(e.branchId || '') === String(row.id) && e.period === month && ['expense', 'capex'].includes(String(e.type || '').toLowerCase()),
    )
    const amt = (e) => (Number.isFinite(+e.reportingAmount) ? +e.reportingAmount : Number.isFinite(+e.netAmount) ? +e.netAmount : 0)
    const payroll = mine
      .filter((e) => /payroll|salar|wage|staff/i.test(String(e.category || '') + ' ' + String(e.description || '')))
      .reduce((a, e) => a + amt(e), 0)
    const total = mine.reduce((a, e) => a + amt(e), 0)
    return { payroll, total, source: mine.length ? 'entries' : 'metrics' }
  }, [row, month, q.data, src])

  const model = useMemo(() => {
    if (!row) return null
    const revenue = Number(row.revenue) || 0
    const cost = Number(row.directCost || 0) + Number(row.opex || 0)
    // Payroll comes from this branch's own expense entries when they carry it.
    // Otherwise the split falls back to the branch's stored cost total, and the
    // screen says which of the two it used.
    const payroll = costSplit && costSplit.source === 'entries' ? Math.min(costSplit.payroll, cost) : 0
    const input = Math.max(0, cost - payroll)

    const p = d.price / 100
    const v = d.volume / 100
    const i = d.input / 100
    const h = d.headcount / 100

    const revenue2 = revenue * (1 + p) * (1 + v)
    const input2 = input * (1 + v) * (1 + i)
    const payroll2 = payroll * (1 + h)
    const cost2 = input2 + payroll2
    const profit2 = revenue2 - cost2
    const margin2 = revenue2 ? profit2 / revenue2 : 0

    const before = { revenue, cost, profit: revenue - cost, margin: revenue ? (revenue - cost) / revenue : 0 }
    const after = { revenue: revenue2, cost: cost2, profit: profit2, margin: margin2 }

    // The sector score is recomputed on the metrics these four drivers move.
    const metricAvg = { ...(row.metricAvg || {}) }
    const moved = []
    const kept = []
    for (const id of Object.keys(metricAvg)) {
      const base = Number(metricAvg[id])
      if (!Number.isFinite(base)) continue
      if (PRICE_IDS.test(id)) {
        metricAvg[id] = base * (1 + p)
        moved.push(id)
      } else if (VOLUME_IDS.test(id)) {
        metricAvg[id] = base * (1 + v)
        moved.push(id)
      } else if (COST_PCT_IDS.test(id)) {
        // A cost percentage falls when price rises and rises with input cost.
        metricAvg[id] = base * ((1 + i) * (1 + h)) / (1 + p)
        moved.push(id)
      } else if (HEAD_IDS.test(id)) {
        metricAvg[id] = base * (1 + h)
        moved.push(id)
      } else {
        kept.push(id)
      }
    }
    // Net margin is derived from the simulated profit, so the score sees it.
    if (revenue) metricAvg.net_margin = (after.profit / revenue) * 100
    const scoreBefore = sector ? sectorScore(row, sector) : null
    const scoreAfter = sector ? sectorScore({ ...row, metricAvg }, sector) : null
    // A metric only changes the score when the sector gives it a threshold. The
    // screen says so rather than showing a score that never moves.
    const rules = sector?.thresholds?.metrics || {}
    // Only a metric whose value actually changed is reported as moved; a driver
    // left at zero changes nothing and must not appear as if it did.
    const movedDetail = moved
      .map((id) => ({ id, before: Number(row.metricAvg?.[id]), after: Number(metricAvg[id]) }))
      .filter((m) => Number.isFinite(m.before) && Math.abs(m.after - m.before) > 1e-9)
    // Net margin is derived, so it is not in the branch's stored metric set; it
    // is added here when it moved so the table shows why the score changed.
    const nmB = row.revenue ? ((row.profit || 0) / row.revenue) * 100 : null
    const nmA = revenue ? (after.profit / revenue) * 100 : null
    if (nmB != null && nmA != null && Math.abs(nmA - nmB) > 1e-9) {
      movedDetail.push({ id: 'net_margin', before: nmB, after: nmA })
    }
    const movedIds = movedDetail.map((m) => m.id)
    const movedWithRule = movedIds.filter((id) => rules[id] || id === 'net_margin')

    return { revenue, cost, payroll, input, before, after, p, v, i, h, moved: movedIds, movedWithRule, movedDetail, kept, scoreBefore, scoreAfter, metricAvg }
  }, [row, d, sector, costSplit])

  if (!month || !rows.length) return <Empty title={t('common.noData')} />

  const set = (k) => (e) => setD((prev) => ({ ...prev, [k]: Number(e.target.value || 0) }))
  const applyPreset = (preset) => setD(preset.v)
  const changed = DRIVERS.some((k) => Number(d[k]) !== 0)

  return (
    <div className="rise">
      <PageIntro title={t('sim.title')} subtitle={t('sim.sub')}>
        <Select
          value={month || ''}
          onChange={(e) => setMonth(e.target.value)}
          options={(months || []).map((m) => ({ value: m, label: fmt.monthLabel(m) }))}
        />
      </PageIntro>

      <MonthSourceNote info={src.infoFor(month)} />

      <Panel title={t('sim.scope')} hint={t('sim.scopeHint')}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label={branchWordOne}>
            <Select
              value={row ? row.id : ''}
              onChange={(e) => setScopeId(e.target.value)}
              options={rows.map((r) => ({ value: r.id, label: pick(r, 'name') || r.id }))}
            />
          </Field>
          {DRIVERS.map((k) => (
            <Field key={k} label={t(`sim.d.${k}`)}>
              <div className="flex items-center gap-2">
                <input
                  className="input"
                  type="number"
                  step="1"
                  value={d[k]}
                  onChange={set(k)}
                  aria-label={t(`sim.d.${k}`)}
                />
                <span className="text-[11.5px] text-[var(--muted)]">%</span>
              </div>
            </Field>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-[11.5px] text-[var(--muted)]">{t('sim.presets')}</span>
          {PRESETS.map((p) => (
            <button key={p.id} type="button" className="btn !h-7 !text-[11px]" onClick={() => applyPreset(p)}>
              {t(`sim.preset.${p.id}`)}
            </button>
          ))}
          <button type="button" className="btn !h-7 !text-[11px]" onClick={() => setD({ price: 0, volume: 0, input: 0, headcount: 0 })}>
            {t('sim.reset')}
          </button>
        </div>
      </Panel>

      <Grid cols={4}>
        <Kpi label={t('sim.kpi.profit')} value={fmt.money(model.after.profit)} tone={model.after.profit >= model.before.profit ? 'pos' : 'neg'} hint={t('sim.kpi.profitHint', { was: fmt.money(model.before.profit) })} />
        <Kpi label={t('sim.kpi.margin')} value={fmt.pct(model.after.margin * 100)} tone={model.after.margin >= model.before.margin ? 'pos' : 'warn'} hint={t('sim.kpi.marginHint', { was: fmt.pct(model.before.margin * 100) })} />
        <Kpi label={t('sim.kpi.score')} value={model.scoreAfter && model.scoreAfter.score != null ? fmt.num(model.scoreAfter.score) : '—'} tone={(model.scoreAfter?.score || 0) >= (model.scoreBefore?.score || 0) ? 'pos' : 'warn'} hint={t('sim.kpi.scoreHint', { was: model.scoreBefore?.score != null ? fmt.num(model.scoreBefore.score) : '—' })} />
        <Kpi label={t('sim.kpi.volume')} value={fmt.money(model.after.revenue)} tone="neutral" hint={t('sim.kpi.volumeHint', { was: fmt.money(model.before.revenue) })} />
      </Grid>

      <Panel className="mt-4" title={t('sim.steps.title')} hint={t('sim.steps.hint')}>
        <div className="overflow-auto">
          <table className="tbl">
            <thead>
              <tr className="text-[var(--muted)] text-[11px] uppercase tracking-wide">
                <th className="text-start py-2">{t('sim.col.step')}</th>
                <th className="text-end py-2">{t('sim.col.before')}</th>
                <th className="text-end py-2">{t('sim.col.after')}</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-t border-[var(--line)]">
                <td className="py-2">{t('sim.row.revenue', { p: d.price, v: d.volume })}</td>
                <td className="py-2 text-end tabular-nums">{fmt.money(model.before.revenue)}</td>
                <td className="py-2 text-end tabular-nums">{fmt.money(model.after.revenue)}</td>
              </tr>
              <tr className="border-t border-[var(--line)]">
                <td className="py-2">{t('sim.row.input', { i: d.input, v: d.volume })}</td>
                <td className="py-2 text-end tabular-nums">{fmt.money(model.input)}</td>
                <td className="py-2 text-end tabular-nums">{fmt.money(model.input * (1 + model.v) * (1 + model.i))}</td>
              </tr>
              <tr className="border-t border-[var(--line)]">
                <td className="py-2">{t('sim.row.payroll', { h: d.headcount })}</td>
                <td className="py-2 text-end tabular-nums">{fmt.money(model.payroll)}</td>
                <td className="py-2 text-end tabular-nums">{fmt.money(model.payroll * (1 + model.h))}</td>
              </tr>
              <tr className="border-t border-[var(--line)] font-medium">
                <td className="py-2">{t('sim.row.profit')}</td>
                <td className="py-2 text-end tabular-nums">{fmt.money(model.before.profit)}</td>
                <td className="py-2 text-end tabular-nums">{fmt.money(model.after.profit)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-[11.5px] leading-relaxed text-[var(--muted)]">
          {t('sim.source', {
            split: costSplit && costSplit.source === 'entries' ? t('sim.sourceEntries') : t('sim.sourceMetrics'),
            payroll: fmt.money(model.payroll),
            input: fmt.money(model.input),
          })}
        </p>
      </Panel>

      <Panel className="mt-4" title={t('sim.score.title')} hint={t('sim.score.hint')}>
        {!sector ? (
          <p className="text-[12px] text-[var(--muted)]">{t('sim.score.noSector')}</p>
        ) : (
          <>
            <p className="text-[12px] leading-relaxed">
              {t('sim.score.body', {
                before: model.scoreBefore?.score != null ? fmt.num(model.scoreBefore.score) : '—',
                after: model.scoreAfter?.score != null ? fmt.num(model.scoreAfter.score) : '—',
              })}
            </p>
            {model.movedDetail.length > 0 && (
              <div className="mt-2 overflow-auto">
                <table className="tbl">
                  <thead>
                    <tr className="text-[var(--muted)] text-[10.5px] uppercase tracking-wide">
                      <th className="text-start py-1.5">{t('sim.score.metric')}</th>
                      <th className="text-end py-1.5">{t('sim.col.before')}</th>
                      <th className="text-end py-1.5">{t('sim.col.after')}</th>
                      <th className="text-end py-1.5">{t('sim.score.scored')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {model.movedDetail.map((m) => (
                      <tr key={m.id} className="border-t border-[var(--line)]">
                        <td className="py-1.5">{m.id}</td>
                        <td className="py-1.5 text-end tabular-nums">{fmt.num(m.before)}</td>
                        <td className="py-1.5 text-end tabular-nums">{fmt.num(m.after)}</td>
                        <td className="py-1.5 text-end">{model.movedWithRule.includes(m.id) ? <Badge tone="info">{t('sim.yes')}</Badge> : <span className="text-[var(--muted)]">{t('sim.no')}</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {model.scoreAfter?.score != null && (
              <p className="mt-2 text-[11.5px] leading-relaxed text-[var(--muted)]">
                {t('sim.score.coverage', {
                  scored: model.scoreAfter.scored,
                  total: model.scoreAfter.total,
                  list: (model.scoreAfter.info || []).join(', ') || '—',
                })}
              </p>
            )}
            {model.movedWithRule.length === 0 && (
              <p className="mt-2 text-[11.5px] leading-relaxed text-[var(--warn)]">{t('sim.score.inert')}</p>
            )}
            <p className="mt-2 text-[11.5px] leading-relaxed text-[var(--muted)]">
              {t('sim.score.kept', { n: model.kept.length, list: model.kept.slice(0, 8).join(', ') })}
            </p>
          </>
        )}
        <p className="mt-3 text-[11.5px] leading-relaxed text-[var(--muted)]">{t('sim.notAdvice')}</p>
        {!changed && <p className="mt-1 text-[11.5px] text-[var(--muted)]">{t('sim.zero')}</p>}
      </Panel>
    </div>
  )
}

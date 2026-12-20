import { useMemo } from 'react'
import { useData } from './DataProvider'
import { useLiveShared } from '../lib/useLive'
import { branchRollup, healthScore } from './analytics'

/**
 * The one path to a month's figures.
 *
 * Approved (or posted) financial entries are the source of truth for a branch
 * and a month. Where a branch has none, the imported monthly history is used
 * instead and the row says so, so no two screens can disagree about the same
 * branch and month, and a fallback never looks like a derived figure.
 *
 * Sector metrics that entries do not carry (portfolio at risk, collection rate,
 * covers, occupancy) keep their imported values on both kinds of row; the
 * screen states that once rather than per row.
 */
export const COUNTED_STATUSES = ['approved', 'posted']

export const entryAmount = (e) =>
  Number.isFinite(+e?.reportingAmount) ? +e.reportingAmount : Number.isFinite(+e?.netAmount) ? +e.netAmount : 0

export function countedEntries(entries, month) {
  return (entries || []).filter(
    (e) => String(e?.status || '').toLowerCase() && COUNTED_STATUSES.includes(String(e.status).toLowerCase()) && (!month || e.period === month),
  )
}

/** Rows for one month, one row per branch, each carrying where its figures came from. */
export function monthRows(branches, metrics, entries, month) {
  const imported = new Map(branchRollup(branches || [], metrics || [], month).map((r) => [r.id, r]))
  const counted = countedEntries(entries, month)

  const fromEntries = new Map()
  for (const e of counted) {
    const key = String(e.branchId || '')
    if (!key) continue
    if (!fromEntries.has(key)) fromEntries.set(key, { revenue: 0, expense: 0, capex: 0, n: 0 })
    const acc = fromEntries.get(key)
    const type = String(e.type || '').toLowerCase()
    const amount = entryAmount(e)
    if (type === 'revenue') acc.revenue += amount
    else if (type === 'capex') acc.capex += amount
    else acc.expense += amount
    acc.n += 1
  }

  const ids = new Set([...imported.keys(), ...fromEntries.keys()])
  const rows = []
  for (const branch of branches || []) {
    if (!ids.has(branch.id)) continue
    const base = imported.get(branch.id) || null
    const derived = fromEntries.get(branch.id) || null
    if (derived) {
      const cost = derived.expense + derived.capex
      const profit = derived.revenue - cost
      rows.push({
        ...branch,
        ...(base || {}),
        revenue: derived.revenue,
        directCost: derived.expense,
        opex: derived.capex,
        cost,
        profit,
        margin: derived.revenue > 0 ? (profit / derived.revenue) * 100 : 0,
        directRatio: derived.revenue > 0 ? (derived.expense / derived.revenue) * 100 : 0,
        opexRatio: derived.revenue > 0 ? (derived.capex / derived.revenue) * 100 : 0,
        metricAvg: base?.metricAvg || {},
        hasData: true,
        entryCount: derived.n,
        source: 'entries',
      })
    } else if (base) {
      rows.push({ ...base, source: 'imported', entryCount: 0 })
    }
  }
  return rows.map((r) => (r.health == null || r.source === 'entries' ? { ...r, health: healthScore(r) } : r))
}

/**
 * Month-on-month comparison is only valid when both months come from the same
 * source for that branch. This drops the branches whose source changed and
 * reports how many were dropped, so a screen can say so instead of showing a
 * swing that is really the source switching.
 */
export function comparable(rows, prevRows) {
  const nowById = new Map((rows || []).map((r) => [r.id, r]))
  const prev = (prevRows || []).filter((p) => nowById.get(p.id)?.source === p.source)
  const keep = new Set(prev.map((p) => p.id))
  return { rows: (rows || []).filter((r) => keep.has(r.id)), prevRows: prev, dropped: (rows || []).length - keep.size }
}

/** The hook every screen uses, so there is exactly one path in the app. */
export function useMonthSource() {
  const { branches, metrics } = useData()
  const q = useLiveShared('financial_entries', { limit: 1000 })
  const entries = useMemo(() => q.data || [], [q.data])
  return useMemo(() => {
    const cache = new Map()
    const rowsFor = (month) => {
      if (!month) return []
      if (!cache.has(month)) cache.set(month, monthRows(branches || [], metrics || [], entries, month))
      return cache.get(month)
    }
    const infoFor = (month) => {
      const rows = rowsFor(month)
      return {
        derived: rows.filter((r) => r.source === 'entries'),
        imported: rows.filter((r) => r.source === 'imported'),
      }
    }
    return { rowsFor, infoFor, entries, loading: q.loading }
  }, [branches, metrics, entries])
}

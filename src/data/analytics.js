/**
 * PVM analytics layer — pure functions over the reported monthly dataset.
 * Every number shown in the product is derived here; no metric is hardcoded
 * in a screen.
 */

export const TOLERANCE = {
  par: 8, // portfolio at risk 30+ tolerance (%)
  collection: 90, // collection rate floor (%)
}

const num = (v) => (Number.isFinite(+v) ? +v : 0)

function blank() {
  return {
    revenue: 0,
    directCost: 0,
    opex: 0,
    portfolio: 0,
    disbursed: 0,
    clients: 0,
    collectionWeighted: 0,
    collected: 0,
    due: 0,
    parWeighted: 0,
    metricSums: {},
    metricCounts: {},
    rows: 0,
  }
}

function accumulate(acc, row) {
  const portfolio = num(row.portfolio)
  acc.revenue += num(row.revenue)
  acc.directCost += num(row.directCost)
  acc.opex += num(row.opex)
  acc.portfolio += portfolio
  acc.disbursed += num(row.disbursed)
  acc.clients += num(row.clients)
  acc.collectionWeighted += num(row.collectionRate) * portfolio
  // Where a row states what was collected and what was due, the collection rate
  // is the ratio of those two sums, not a weighted average of branch rates.
  acc.collected += num(row.collected)
  acc.due += num(row.due)
  acc.parWeighted += num(row.par30) * portfolio
  // Every other numeric column a sector reports is carried through, so a
  // sector's own metrics (covers, food cost, occupancy, tonnage) reach the
  // screens without the engine knowing their names in advance.
  // Branch rows already carry their own per-branch sums; merge them so a
  // company-level figure is the sum of branches, not of nothing.
  if (row.metricSums) {
    for (const [key, value] of Object.entries(row.metricSums)) {
      if (typeof value !== 'number') continue
      acc.metricSums[key] = (acc.metricSums[key] || 0) + value
      acc.metricCounts[key] = (acc.metricCounts[key] || 0) + 1
    }
  }
  for (const [key, value] of Object.entries(row)) {
    if (key === 'id' || key === 'month' || key === 'branchId' || typeof value !== 'number') continue
    acc.metricSums[key] = (acc.metricSums[key] || 0) + value
    acc.metricCounts[key] = (acc.metricCounts[key] || 0) + 1
  }
  acc.rows += 1
  return acc
}

/**
 * Ratios that must come from their own numerator and denominator.
 *
 * A percentage averaged across branches answers a different question from the
 * percentage of the whole: three branches at 90/90/10 do not collect 63%. These
 * are computed from the summed bases instead. A percentage whose base is not in
 * the row data cannot be aggregated this way, so it keeps the branch mean and is
 * labelled as such rather than passed off as a portfolio figure.
 */
const RATIO_OF_SUMS = {
  collectionRate: (acc) =>
    acc.due > 0 ? (acc.collected / acc.due) * 100 : acc.portfolio > 0 ? (acc.collectionWeighted / acc.portfolio) : null,
  par30: (acc) => (acc.portfolio > 0 ? (acc.parWeighted / acc.portfolio) : null),
  // gross_margin_pct is deliberately NOT here: the seeded percentages do not
  // reconcile with (revenue − directCost) / revenue (mean 9.5% vs 63.3% on the
  // same rows), so the base of that metric is unconfirmed. Until the metric
  // owner states it, the figure keeps the branch mean and says so.
}

/** Percentages whose base is not carried in the row: mean of branches, stated. */
const BRANCH_MEAN_PERCENT = new Set([
  'otif_pct', 'fill_rate_pct', 'returns_pct', 'expiry_pct', 'rx_share_pct',
  'like_for_like_pct', 'cm_ratio_pct', 'gross_margin_pct',
])

function finish(acc) {
  const cost = acc.directCost + acc.opex
  const profit = acc.revenue - cost
  const metricAvg = {}
  const metricBasis = {}
  for (const [key, sum] of Object.entries(acc.metricSums || {})) {
    if (RATIO_OF_SUMS[key]) {
      const value = RATIO_OF_SUMS[key](acc)
      if (value != null) {
        metricAvg[key] = value
        metricBasis[key] = 'ratio-of-sums'
        continue
      }
    }
    const n = acc.metricCounts[key] || 0
    metricAvg[key] = n ? sum / n : 0
    metricBasis[key] = BRANCH_MEAN_PERCENT.has(key) ? 'branch-mean' : 'mean'
  }
  return {
    ...acc,
    metricAvg,
    metricBasis,
    cost,
    profit,
    margin: acc.revenue > 0 ? (profit / acc.revenue) * 100 : 0,
    directRatio: acc.revenue > 0 ? (acc.directCost / acc.revenue) * 100 : 0,
    opexRatio: acc.revenue > 0 ? (acc.opex / acc.revenue) * 100 : 0,
    collectionRate: acc.portfolio > 0 ? acc.collectionWeighted / acc.portfolio : 0,
    par30: acc.portfolio > 0 ? acc.parWeighted / acc.portfolio : 0,
    costPerClient: acc.clients > 0 ? cost / acc.clients : 0,
    profitPerClient: acc.clients > 0 ? profit / acc.clients : 0,
  }
}

export function summarise(rows) {
  return finish(rows.reduce(accumulate, blank()))
}

export function monthsOf(metrics) {
  return [...new Set(metrics.map((m) => m.month))].sort()
}

/**
 * Months that actually carry a reported figure. A period key can exist with
 * every value null (a month opened but never filled), and a screen that opens
 * on one of those shows nothing but dashes.
 */
export function monthsWithData(metrics) {
  // Base financial fields every row carries. A month that has only these was
  // opened but never reported: the sector's own indicators are still empty, so
  // a screen that opens on it shows a table of dashes.
  const skip = new Set([
    'month', 'branchId', 'id', 'tenantId',
    'revenue', 'directCost', 'opex', 'disbursed', 'par30', 'clients',
    'portfolio', 'collectionRate',
  ])
  const out = new Set()
  for (const row of metrics || []) {
    for (const [k, v] of Object.entries(row)) {
      if (skip.has(k)) continue
      if (typeof v === 'number' && Number.isFinite(v)) {
        out.add(row.month)
        break
      }
    }
  }
  return [...out].sort()
}

/** Previous month key of a 'YYYY-MM' string. */
export function prevMonth(month) {
  const [y, m] = String(month).split('-').map(Number)
  if (!y || !m) return null
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
}

export function rowsFor(metrics, month) {
  return month ? metrics.filter((m) => m.month === month) : metrics
}

export function branchRollup(branches, metrics, month) {
  const byBranch = new Map()
  for (const row of rowsFor(metrics, month)) {
    if (!byBranch.has(row.branchId)) byBranch.set(row.branchId, [])
    byBranch.get(row.branchId).push(row)
  }
  return branches
    .map((branch) => {
      const rows = byBranch.get(branch.id) || []
      const totals = summarise(rows)
      return { ...branch, ...totals, hasData: rows.length > 0, health: healthScore(totals) }
    })
    .filter((b) => b.hasData)
}

export function govRollup(branchRows) {
  const map = new Map()
  for (const branch of branchRows) {
    if (!map.has(branch.govEn)) {
      map.set(branch.govEn, {
        key: branch.govEn,
        govEn: branch.govEn,
        govAr: branch.govAr,
        branches: [],
      })
    }
    map.get(branch.govEn).branches.push(branch)
  }
  return [...map.values()]
    .map((g) => {
      const totals = finish(
        g.branches.reduce((acc, b) => {
          acc.revenue += b.revenue
          acc.directCost += b.directCost
          acc.opex += b.opex
          acc.portfolio += b.portfolio
          acc.disbursed += b.disbursed
          acc.clients += b.clients
          acc.collectionWeighted += b.collectionRate * b.portfolio
          acc.parWeighted += b.par30 * b.portfolio
          acc.rows += 1
          return acc
        }, blank()),
      )
      return { ...g, ...totals, health: healthScore(totals) }
    })
    .sort((a, b) => b.profit - a.profit)
}

export function areaRollup(branchRows) {
  const map = new Map()
  for (const branch of branchRows) {
    const key = `${branch.govEn}|${branch.areaEn}`
    if (!map.has(key)) {
      map.set(key, { key, areaEn: branch.areaEn, areaAr: branch.areaAr, govEn: branch.govEn, govAr: branch.govAr, branches: [] })
    }
    map.get(key).branches.push(branch)
  }
  return [...map.values()].map((a) => {
    const rows = a.branches
    const revenue = rows.reduce((s, r) => s + r.revenue, 0)
    const cost = rows.reduce((s, r) => s + r.cost, 0)
    const profit = revenue - cost
    return {
      ...a,
      revenue,
      cost,
      profit,
      margin: revenue > 0 ? (profit / revenue) * 100 : 0,
    }
  })
}

export function trendByMonth(metrics, monthFilter) {
  const months = monthsOf(metrics)
  return months
    .filter((m) => !monthFilter || m <= monthFilter)
    .map((month) => {
      const totals = summarise(metrics.filter((m) => m.month === month))
      return { month, ...totals }
    })
}

export function branchTrend(metrics, branchId) {
  const rows = metrics.filter((m) => m.branchId === branchId)
  return monthsOf(rows).map((month) => ({ month, ...summarise(rows.filter((r) => r.month === month)) }))
}

/** Composite branch health: margin 35%, portfolio quality 35%, collections 30%. */
export function healthScore(totals) {
  if (!totals || !totals.rows) return 0
  const marginScore = clamp((totals.margin / 20) * 100)
  const parScore = clamp(((15 - totals.par30) / 15) * 100)
  const collectionScore = clamp(((totals.collectionRate - 80) / 20) * 100)
  return Math.round(marginScore * 0.35 + parScore * 0.35 + collectionScore * 0.3)
}

export function healthBand(score) {
  if (score >= 75) return 'strong'
  if (score >= 60) return 'stable'
  if (score >= 45) return 'watch'
  return 'atRisk'
}

export function healthTone(score) {
  if (score >= 75) return 'pos'
  if (score >= 60) return 'teal'
  if (score >= 45) return 'warn'
  return 'neg'
}

function clamp(v) {
  return Math.max(0, Math.min(100, Number.isFinite(v) ? v : 0))
}

export function delta(current, previous) {
  const c = num(current)
  const p = num(previous)
  const abs = c - p
  const pct = p !== 0 ? (abs / Math.abs(p)) * 100 : null
  return { abs, pct, up: abs > 0, flat: Math.abs(abs) < 0.0001 }
}

/**
 * Early-warning rules evaluated against the reported period.
 * Each alert carries raw values; the screen localizes and formats them.
 */
export function deriveAlerts(branchRows, metrics, month, thresholds = TOLERANCE) {
  const lim = { ...TOLERANCE, ...(thresholds || {}) }
  const group = summarise(branchRows)
  const out = []
  const prev = prevMonth(month)
  const beforePrev = prev ? prevMonth(prev) : null

  for (const branch of branchRows) {
    const name = { nameEn: branch.nameEn, nameAr: branch.nameAr }

    if (branch.par30 > lim.par) {
      out.push({
        id: `par:${branch.id}:${month}`,
        kind: 'par',
        severity: branch.par30 > lim.par * 1.5 ? 'critical' : 'warning',
        branchId: branch.id,
        ...name,
        pct: branch.par30,
        threshold: lim.par,
        weight: branch.par30 + (branch.par30 > lim.par * 1.5 ? 20 : 0),
      })
    }

    if (branch.profit < 0) {
      out.push({
        id: `loss:${branch.id}:${month}`,
        kind: 'loss',
        severity: 'critical',
        branchId: branch.id,
        ...name,
        amount: branch.profit,
        month,
        weight: 100 + Math.abs(branch.margin),
      })
    }

    if (branch.collectionRate > 0 && branch.collectionRate < lim.collection) {
      out.push({
        id: `collection:${branch.id}:${month}`,
        kind: 'collection',
        severity: branch.collectionRate < lim.collection - 3 ? 'critical' : 'warning',
        branchId: branch.id,
        ...name,
        pct: branch.collectionRate,
        threshold: lim.collection,
        month,
        weight: 60 + (lim.collection - branch.collectionRate),
      })
    }

    if (prev && beforePrev) {
      const series = branchTrend(metrics, branch.id).filter((p) => p.month <= month)
      const last = series.find((p) => p.month === month)
      const threeAgo = series.find((p) => p.month === prevMonth(prev))
      if (last && threeAgo) {
        const drop = threeAgo.collectionRate - last.collectionRate
        if (drop >= 1) {
          out.push({
            id: `drop:${branch.id}:${month}`,
            kind: 'drop',
            severity: drop >= 2.5 ? 'warning' : 'info',
            branchId: branch.id,
            ...name,
            pct: drop,
            fromMonth: threeAgo.month,
            toMonth: month,
            weight: 40 + drop,
          })
        }
      }
    }

    if (group.margin > 0 && branch.margin < group.margin - (lim.marginGap || 5)) {
      out.push({
        id: `margin:${branch.id}:${month}`,
        kind: 'margin',
        severity: 'info',
        branchId: branch.id,
        ...name,
        pct: branch.margin,
        avg: group.margin,
        gap: group.margin - branch.margin,
        weight: 20 + (group.margin - branch.margin),
      })
    }
  }

  const order = { critical: 0, warning: 1, info: 2 }
  return out.sort((a, b) => order[a.severity] - order[b.severity] || b.weight - a.weight)
}

export function alertCopy(alert, t, fmt, pick) {
  const branchLabel = pick(alert, 'name')
  switch (alert.kind) {
    case 'par':
      return {
        title: t('alert.par.title'),
        body: t('alert.par.body', { branch: branchLabel, value: fmt.pct(alert.pct), threshold: fmt.pct(alert.threshold, 0) }),
        action: t('alert.par.action'),
      }
    case 'loss':
      return {
        title: t('alert.loss.title'),
        body: t('alert.loss.body', { branch: branchLabel, value: fmt.moneyCompact(Math.abs(alert.amount)), period: fmt.monthLabel(alert.month) }),
        action: t('alert.loss.action'),
      }
    case 'sector': {
      const metric = { nameEn: alert.metricNameEn, nameAr: alert.metricNameAr, unit: alert.unit }
      const value = String(alert.unit || '').includes('%') ? fmt.pct(alert.value, 1) : alert.unit === 'count' ? fmt.num(alert.value) : fmt.moneyCompact(alert.value)
      const limit = alert.threshold == null ? '—' : String(alert.unit || '').includes('%') ? fmt.pct(alert.threshold, 0) : fmt.num(alert.threshold)
      return {
        title: t('alert.sector.title', { metric: pick(metric, 'name') }),
        body: t('alert.sector.body', { branch: branchLabel, metric: pick(metric, 'name'), value, limit }),
        action: t('alert.sector.action'),
      }
    }
    case 'collection':
      return {
        title: t('alert.collection.title'),
        body: t('alert.collection.body', { branch: branchLabel, value: fmt.pct(alert.pct) }),
        action: t('alert.collection.action'),
      }
    case 'drop':
      return {
        title: t('alert.drop.title'),
        body: t('alert.drop.body', {
          branch: branchLabel,
          value: fmt.num1(alert.pct),
          from: fmt.monthLabel(alert.fromMonth),
          to: fmt.monthLabel(alert.toMonth),
        }),
        action: t('alert.drop.action'),
      }
    default:
      return {
        title: t('alert.margin.title'),
        body: t('alert.margin.body', {
          branch: branchLabel,
          value: fmt.pct(alert.pct),
          avg: fmt.pct(alert.avg),
          gap: fmt.pct(alert.gap),
        }),
        action: t('alert.margin.action'),
      }
  }
}

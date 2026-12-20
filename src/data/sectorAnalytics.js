/**
 * Sector scoring and early warning. A sector brings its own metrics, its own
 * branch-health weights and its own warning levels, so nothing here knows a
 * metric by name: it reads the registry and applies it.
 */

/**
 * A registry metric and the stored row can carry the same figure under two
 * names: the registry uses the dictionary's id, the entry form stored the field
 * under its own. The report layer already bridges the two (FIELD_ALIASES in
 * sectorReports.js); scoring and early warning read the same rows, so they need
 * the same bridge or a threshold on collection rate never finds a value.
 */
const METRIC_ALIASES = {
  collection_rate: 'collectionRate',
  disbursement: 'disbursed',
  active_borrowers: 'clients',
}

export function metricValue(branch, id) {
  // Net margin is derived from the branch's own figures, so a sector can score
  // profit without storing a second copy of it per branch. `margin` on a row is
  // already a percentage (analytics.js computes profit / revenue * 100); reading
  // it as a fraction multiplied a −19.5% month into −1,946% on screen.
  if (id === 'net_margin') {
    const stored = Number(branch?.metricAvg?.net_margin)
    if (Number.isFinite(stored)) return stored
    const m = Number(branch?.margin)
    if (Number.isFinite(m)) return m
    const rev = Number(branch?.revenue)
    const profit = Number(branch?.profit)
    if (Number.isFinite(rev) && rev !== 0 && Number.isFinite(profit)) return (profit / rev) * 100
  }
  const v = branch?.metricAvg?.[id] ?? branch?.metricAvg?.[METRIC_ALIASES[id]]
  return Number.isFinite(v) ? v : null
}

/** Where a value sits against the sector's own warning and critical levels. */
export function metricStatus(metric, value, thresholds) {
  if (value == null) return { status: 'none', score: null }
  const rule = thresholds?.metrics?.[metric.id]
  // A metric with no warning level for this sector is informational: it is
  // shown, but it does not feed the score. Scoring it as a flat 100 diluted the
  // composite and let a loss leave the score untouched.
  if (!rule) return { status: 'info', score: null }
  const above = rule.dir !== 'below'
  const warn = Number(rule.warn)
  const critical = Number(rule.critical)
  const worse = (v, limit) => (above ? v >= limit : v <= limit)
  if (Number.isFinite(critical) && worse(value, critical)) return { status: 'critical', score: 25 }
  if (Number.isFinite(warn) && worse(value, warn)) return { status: 'warn', score: 55 }
  return { status: 'good', score: 100 }
}

/**
 * Branch health from the sector's weights: each metric scores against its own
 * levels, the five BSVI dimensions take the average of their metrics, and the
 * composite is the weighted mean of the dimensions that actually reported.
 */
export function sectorScore(branch, sector) {
  const metrics = Array.isArray(sector?.metrics) ? sector.metrics : []
  const weights = sector?.weights || {}
  const dims = {}
  const info = []
  let scored = 0
  for (const m of metrics) {
    const st = metricStatus(m, metricValue(branch, m.id), sector?.thresholds)
    if (st.score == null) {
      if (st.status === 'info') info.push(m.id)
      continue
    }
    scored += 1
    const d = m.dimension || 'S'
    if (!dims[d]) dims[d] = { sum: 0, n: 0 }
    dims[d].sum += st.score
    dims[d].n += 1
  }
  const dimScores = {}
  let weighted = 0
  let weightUsed = 0
  for (const [d, v] of Object.entries(dims)) {
    const score = v.sum / v.n
    dimScores[d] = Math.round(score)
    const w = Number(weights[d])
    if (Number.isFinite(w)) {
      weighted += w * score
      weightUsed += w
    }
  }
  const values = Object.values(dimScores)
  const score = weightUsed > 0 ? Math.round(weighted / weightUsed) : values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null
  return { score, dims: dimScores, scored, total: metrics.length, info }
}

/** Every sector metric that has crossed its warning or critical level. */
export function sectorAlerts(branchRows, sector, month) {
  const metrics = Array.isArray(sector?.metrics) ? sector.metrics : []
  const out = []
  for (const branch of branchRows) {
    for (const m of metrics) {
      const value = metricValue(branch, m.id)
      const st = metricStatus(m, value, sector?.thresholds)
      if (st.status !== 'warn' && st.status !== 'critical') continue
      out.push({
        id: `sector:${m.id}:${branch.id}:${month}`,
        kind: 'sector',
        metricId: m.id,
        metricNameEn: m.nameEn,
        metricNameAr: m.nameAr,
        unit: m.unit,
        severity: st.status === 'critical' ? 'critical' : 'warning',
        branchId: branch.id,
        nameEn: branch.nameEn,
        nameAr: branch.nameAr,
        value,
        threshold: sector?.thresholds?.metrics?.[m.id]?.warn,
        weight: st.status === 'critical' ? 90 : 50,
        month,
      })
    }
  }
  return out
}

/** A sector metric in its own unit. */
export function formatMetric(fmt, metric, value) {
  if (value == null) return '—'
  const unit = String(metric?.unit || '')
  if (unit.includes('%')) return fmt.pct(value, 1)
  if (unit === 'count') return fmt.num(value)
  // A rate keeps one decimal wherever it is shown: a cost per km of 8.3 is not 8.
  if (metric?.agg === 'avg') return fmt.money1(value)
  return fmt.moneyCompact(value)
}

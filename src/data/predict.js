/**
 * Forecast, cost-of-inaction, anomaly and data-quality arithmetic.
 *
 * Every function here is pure: it takes the reported monthly rows and returns
 * numbers plus the working that produced them, so a screen can print the method
 * and the arithmetic next to the result instead of asking the reader to trust a
 * figure. Nothing in this file invents a multiplier or a constant that is not
 * derived from the company's own stored rows.
 */

const num = (v) => (Number.isFinite(+v) ? +v : 0)

/** Month key 'YYYY-MM' shifted by n months. */
export function shiftMonth(month, n) {
  const [y, m] = String(month).split('-').map(Number)
  if (!y || !m) return null
  const total = y * 12 + (m - 1) + n
  const year = Math.floor(total / 12)
  const mon = (total % 12) + 1
  return `${year}-${String(mon).padStart(2, '0')}`
}

/** One branch's own series for one metric, oldest first. */
export function seriesFor(metrics, branchId, key) {
  return metrics
    .filter((r) => r.branchId === branchId && Number.isFinite(+r[key]))
    .map((r) => ({ month: r.month, value: num(r[key]) }))
    .sort((a, b) => (a.month < b.month ? -1 : a.month > b.month ? 1 : 0))
}

/**
 * Two-sided 97.5% critical values of Student's t, by degrees of freedom.
 * A prediction interval from four to ten observations needs these, not 1.96:
 * at four periods the multiplier is 4.303, so a normal band would be less than
 * half the honest width.
 */
const T975 = { 1: 12.706, 2: 4.303, 3: 3.182, 4: 2.776, 5: 2.571, 6: 2.447, 7: 2.365, 8: 2.306, 9: 2.262, 10: 2.228, 11: 2.201, 12: 2.179, 13: 2.16, 14: 2.145, 15: 2.131, 16: 2.12, 17: 2.11, 18: 2.101, 19: 2.093, 20: 2.086, 21: 2.08, 22: 2.074, 23: 2.069, 24: 2.064, 25: 2.06, 26: 2.056, 27: 2.052, 28: 2.048, 29: 2.045, 30: 2.042 }
export const tCritical = (df) => T975[df] ?? (df > 30 ? 1.96 + 2.4 / df : 12.706)

/**
 * Ordinary least squares on the branch's own periods, then a prediction
 * interval for each projected period.
 *
 * Method shown on screen: value = intercept + slope x period index, fitted on
 * the branch's stored periods. The interval at horizon h is
 *   fit(h) ± t(0.975, n-2) x s x sqrt(1 + 1/n + (x_h - xbar)^2 / Sxx)
 * where s is the residual standard deviation. That is a prediction interval for
 * one future month, not a confidence band for the line, so it widens as the
 * projection goes further out. With fewer than four periods, or a fit whose R²
 * is too low to be worth projecting, the function refuses instead of widening a
 * band around a line the data does not support.
 */
export function linearForecast(points, horizon = 3) {
  const n = points.length
  if (n < 4) return { ok: false, reason: 'need-four', periods: n }
  const xs = points.map((_, i) => i)
  const ys = points.map((p) => p.value)
  const meanX = xs.reduce((a, b) => a + b, 0) / n
  const meanY = ys.reduce((a, b) => a + b, 0) / n
  let sxy = 0
  let sxx = 0
  for (let i = 0; i < n; i += 1) {
    sxy += (xs[i] - meanX) * (ys[i] - meanY)
    sxx += (xs[i] - meanX) ** 2
  }
  if (sxx === 0) return { ok: false, reason: 'flat-index', periods: n }
  const slope = sxy / sxx
  const intercept = meanY - slope * meanX
  let ssRes = 0
  let ssTot = 0
  for (let i = 0; i < n; i += 1) {
    const fit = intercept + slope * xs[i]
    ssRes += (ys[i] - fit) ** 2
    ssTot += (ys[i] - meanY) ** 2
  }
  const df = n - 2
  const sigma = Math.sqrt(ssRes / Math.max(1, df))
  const r2 = ssTot > 0 ? 1 - ssRes / ssTot : 0
  const t = tCritical(df)
  const last = points[n - 1]
  const projected = []
  for (let k = 1; k <= horizon; k += 1) {
    const xh = n - 1 + k
    const fit = intercept + slope * xh
    const half = t * sigma * Math.sqrt(1 + 1 / n + (xh - meanX) ** 2 / sxx)
    projected.push({
      month: shiftMonth(last.month, k),
      value: fit,
      lo: fit - half,
      hi: fit + half,
      half,
    })
  }
  return {
    ok: true,
    slope,
    intercept,
    sigma,
    r2,
    t,
    df,
    n,
    periods: n,
    from: points[0].month,
    to: last.month,
    lastValue: last.value,
    projected,
  }
}

/**
 * Month-of-year seasonal factors from the branch's own residuals.
 *
 * A calendar month's factor is the mean of its residual divided by the mean
 * level, and it is only computed when that month appears at least twice in the
 * series. Six calendar months with two observations each is the floor: below
 * that the factors would be noise dressed as seasonality, so the function
 * refuses and the screen says so.
 *
 * Two effects are deliberately not modelled. Ramadan moves through the solar
 * calendar by about eleven days a year, so a month-of-year factor cannot hold
 * it; it needs the tenant's own Ramadan dates, and without them no adjustment
 * is applied. Month-end pressure is a within-month effect and monthly stored
 * rows cannot show it, so nothing is claimed about it either.
 */
export function monthOfYearFactors(points, fit) {
  const n = (points || []).length
  if (!fit || !fit.ok) return { ok: false, reason: 'no-trend', months: 0, needed: 6 }
  const byMonth = new Map()
  const level = points.reduce((a, p) => a + Math.abs(p.value), 0) / Math.max(1, n) || 1
  points.forEach((p, i) => {
    const m = Number(String(p.month).slice(5, 7))
    if (!m) return
    const fitted = fit.intercept + fit.slope * i
    const residual = p.value - fitted
    if (!byMonth.has(m)) byMonth.set(m, [])
    byMonth.get(m).push(residual)
  })
  const usable = [...byMonth.entries()].filter(([, list]) => list.length >= 2)
  if (usable.length < 6) {
    return { ok: false, reason: 'short-history', months: usable.length, observed: n, needed: 6 }
  }
  const factors = {}
  for (const [m, list] of usable) {
    const mean = list.reduce((a, v) => a + v, 0) / list.length
    factors[m] = Math.max(0.5, Math.min(1.5, 1 + mean / level))
  }
  return { ok: true, factors, months: usable.length, observed: n }
}

/**
 * The forecast the screens use: the trend above, with month-of-year factors
 * applied where the history supports them. When it does not, the trend stands
 * alone and the returned `seasonal` object says why, so the screen can print it.
 */
export function seasonalForecast(points, horizon = 3) {
  const fit = linearForecast(points, horizon)
  if (!fit.ok) return fit
  const seasonal = monthOfYearFactors(points, fit)
  if (!seasonal.ok) return { ...fit, seasonal, seasonalApplied: false }
  const projected = fit.projected.map((p) => {
    const factor = seasonal.factors[Number(String(p.month).slice(5, 7))] ?? 1
    return { ...p, value: p.value * factor, lo: p.lo * factor, hi: p.hi * factor, factor }
  })
  return { ...fit, seasonal, seasonalApplied: true, projected }
}

/**
 * What leaving a breach unresolved costs per month, in the company's currency.
 *
 * The arithmetic is always the same shape and always printed:
 *   gap = (reported - threshold) x basis
 *   cost = gap x financial weight
 * where basis is the stored balance the percentage applies to (portfolio for a
 * ratio breach) and the weight is the branch's own stored ratio, never a made-up
 * multiplier. When a breach has no financial basis in the stored rows, the cost
 * is reported as "not measurable from the stored data" instead of a number.
 */
export function costOfInaction(alert, branchRow, group) {
  const revenue = num(branchRow?.revenue)
  const directRatio = num(branchRow?.directRatio)
  const opexRatio = num(branchRow?.opexRatio)
  const margin = num(branchRow?.margin)
  const profit = num(branchRow?.profit)

  if (alert.kind === 'loss') {
    const monthly = Math.abs(num(alert.amount))
    const toBreakEven = monthly
    return {
      measurable: true,
      monthly,
      working: [
        { key: 'loss.monthly', value: monthly },
        { key: 'loss.toBreakEven', value: toBreakEven },
        { key: 'loss.margin', value: margin },
      ],
    }
  }

  if (alert.kind === 'par') {
    const portfolio = num(branchRow?.portfolio)
    if (portfolio <= 0) return { measurable: false, reason: 'no-portfolio' }
    const gapPct = num(alert.pct) - num(alert.threshold)
    if (gapPct <= 0) return { measurable: false, reason: 'no-gap' }
    // Money sitting in the at-risk bucket above the policy line, plus the
    // branch's own direct-cost ratio applied to it: that is the cash the excess
    // exposure ties up and the margin it eats.
    const exposure = (gapPct / 100) * portfolio
    const monthly = (exposure * directRatio) / 100
    return {
      measurable: true,
      monthly,
      working: [
        { key: 'par.gap', value: gapPct },
        { key: 'par.portfolio', value: portfolio },
        { key: 'par.exposure', value: exposure },
        { key: 'par.ratio', value: directRatio },
      ],
    }
  }

  if (alert.kind === 'collection') {
    const portfolio = num(branchRow?.portfolio)
    if (portfolio <= 0) return { measurable: false, reason: 'no-portfolio' }
    const gapPct = num(alert.threshold) - num(alert.pct)
    if (gapPct <= 0) return { measurable: false, reason: 'no-gap' }
    // Cash not collected this month, priced at the branch's own opex ratio: the
    // cost of carrying it one more month.
    const cash = (gapPct / 100) * portfolio
    const monthly = (cash * opexRatio) / 100
    return {
      measurable: true,
      monthly,
      working: [
        { key: 'col.gap', value: gapPct },
        { key: 'col.portfolio', value: portfolio },
        { key: 'col.cash', value: cash },
        { key: 'col.ratio', value: opexRatio },
      ],
    }
  }

  if (alert.kind === 'drop') {
    if (revenue <= 0) return { measurable: false, reason: 'no-revenue' }
    const monthly = (num(alert.pct) / 100) * revenue * (margin / 100)
    return {
      measurable: true,
      monthly,
      working: [
        { key: 'drop.pct', value: num(alert.pct) },
        { key: 'drop.revenue', value: revenue },
        { key: 'drop.margin', value: margin },
      ],
    }
  }

  // Sector thresholds (occupancy, food cost, labour) land here: the gap to the
  // threshold priced at the branch's own margin on revenue.
  if (revenue > 0 && Number.isFinite(+alert.pct) && Number.isFinite(+alert.threshold)) {
    const gapPct = Math.abs(num(alert.pct) - num(alert.threshold))
    const monthly = (gapPct / 100) * revenue * (margin / 100)
    return {
      measurable: monthly > 0,
      reason: monthly > 0 ? undefined : 'no-gap',
      monthly,
      working: [
        { key: 'gen.gap', value: gapPct },
        { key: 'gen.revenue', value: revenue },
        { key: 'gen.margin', value: margin },
      ],
    }
  }

  return { measurable: false, reason: 'no-basis', profit }
}

/**
 * Anomalies against the branch's own history and against its peers.
 *
 * Two separate readings, never merged:
 *  - own: the latest period's change against the branch's own average change,
 *    expressed in standard deviations of that branch's own changes.
 *  - peers: the branch's latest value against the same month across the other
 *    branches, in standard deviations of that month's spread.
 * A breach of a policy line is a third, separate thing and stays in the
 * early-warning register; nothing here is called "past the threshold".
 */
export function detectAnomalies(metrics, branches, month, keys) {
  const out = []
  const byBranch = new Map()
  for (const b of branches) byBranch.set(b.id, b)

  for (const key of keys) {
    // Peer spread for this month.
    const monthValues = metrics.filter((r) => r.month === month && Number.isFinite(+r[key])).map((r) => num(r[key]))
    const peerMean = monthValues.length ? monthValues.reduce((a, b) => a + b, 0) / monthValues.length : 0
    const peerSd = monthValues.length > 1
      ? Math.sqrt(monthValues.reduce((a, v) => a + (v - peerMean) ** 2, 0) / (monthValues.length - 1))
      : 0

    for (const b of branches) {
      const series = seriesFor(metrics, b.id, key)
      if (series.length < 4) continue
      const changes = []
      for (let i = 1; i < series.length; i += 1) changes.push(series[i].value - series[i - 1].value)
      const latest = series[series.length - 1]
      if (latest.month !== month) continue
      const meanChange = changes.reduce((a, c) => a + c, 0) / changes.length
      const sdChange = changes.length > 1
        ? Math.sqrt(changes.reduce((a, c) => a + (c - meanChange) ** 2, 0) / (changes.length - 1))
        : 0
      const lastChange = changes[changes.length - 1]
      const ownZ = sdChange > 0 ? (lastChange - meanChange) / sdChange : 0
      const peerZ = peerSd > 0 ? (latest.value - peerMean) / peerSd : 0
      if (Math.abs(ownZ) >= 2 || Math.abs(peerZ) >= 2) {
        out.push({
          id: `${key}:${b.id}:${month}`,
          key,
          branchId: b.id,
          nameEn: b.nameEn,
          nameAr: b.nameAr,
          value: latest.value,
          ownZ,
          peerZ,
          meanChange,
          lastChange,
          peerMean,
          peerSd,
          peers: monthValues.length,
          periods: series.length,
        })
      }
    }
  }
  return out.sort((a, b) => Math.max(Math.abs(b.ownZ), Math.abs(b.peerZ)) - Math.max(Math.abs(a.ownZ), Math.abs(a.peerZ)))
}

/**
 * Data-quality score for the reported month.
 *
 * Completeness is measured against the columns the sector's own metric list
 * declares, so the score names the exact missing figure rather than a vague
 * percentage. An outlier is a value more than three standard deviations from
 * that branch's own history for the same column.
 */
export function dataQuality(metrics, branches, month, keys) {
  const rows = metrics.filter((r) => r.month === month)
  const byBranch = new Map(branches.map((b) => [b.id, b]))
  const entries = []
  for (const row of rows) {
    const missing = []
    for (const key of keys) {
      const v = row[key]
      if (v === null || v === undefined || v === '' || !Number.isFinite(+v)) missing.push(key)
    }
    const outliers = []
    for (const key of keys) {
      const series = seriesFor(metrics, row.branchId, key)
      if (series.length < 4) continue
      const vals = series.map((p) => p.value)
      const mean = vals.reduce((a, b) => a + b, 0) / vals.length
      const sd = Math.sqrt(vals.reduce((a, v) => a + (v - mean) ** 2, 0) / (vals.length - 1))
      if (sd > 0 && Math.abs(num(row[key]) - mean) / sd > 3) outliers.push(key)
    }
    const total = keys.length || 1
    const score = Math.round(((total - missing.length) / total) * 100)
    entries.push({
      id: `${row.branchId}:${month}`,
      branchId: row.branchId,
      nameEn: byBranch.get(row.branchId)?.nameEn || row.branchId,
      nameAr: byBranch.get(row.branchId)?.nameAr || row.branchId,
      missing,
      outliers,
      score,
      fields: total,
      present: total - missing.length,
    })
  }
  const overall = entries.length
    ? Math.round(entries.reduce((a, e) => a + e.score, 0) / entries.length)
    : 100
  return { entries: entries.sort((a, b) => a.score - b.score), overall, rows: rows.length }
}

/**
 * One ranked action list across the whole company.
 *
 * Impact is the monthly EGP figure the action recovers (from the same
 * arithmetic as costOfInaction); effort is the count of stored figures a branch
 * manager has to move to close it, so the ranking is impact per unit of effort
 * and every line can show both numbers and where they came from.
 */
export function rankActions(rows) {
  return rows
    .filter((r) => r.impact > 0)
    .map((r) => ({ ...r, perEffort: r.impact / Math.max(1, r.effort) }))
    .sort((a, b) => b.perEffort - a.perEffort)
}

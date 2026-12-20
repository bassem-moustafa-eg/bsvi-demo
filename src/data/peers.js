/**
 * Peer position inside one company.
 *
 * For one sector metric and one month, this puts each branch's figure against
 * the other branches that reported the same metric: its percentile, and how far
 * it sits from the sector's own target. Two rules keep it honest.
 *
 * A percentile needs at least two figures. Where a branch is the only one with a
 * figure for that metric, the row says so and carries no percentile, because a
 * percentile of one is not a comparison.
 *
 * Direction comes from the metric registry: on a metric where a lower figure is
 * better, a branch is ahead when its figure is smaller. A metric the sector
 * gives no target for reports no gap rather than a gap against a number nobody
 * set.
 */

const finite = (v) => Number.isFinite(+v) && v !== null && v !== ''

/**
 * @param rows     the branches in scope this month
 * @param metrics  the sector's metric registry
 * @param valueOf  (branch, metricId) => number | null
 */
export function peerPosition(rows, metrics, valueOf) {
  const branches = rows || []
  const out = []
  for (const metric of metrics || []) {
    const reported = branches
      .map((branch) => ({ branch, value: valueOf(branch, metric.id) }))
      .filter((r) => finite(r.value))
      .map((r) => ({ ...r, value: Number(r.value) }))
    if (!reported.length) continue
    const lowerIsBetter = metric.direction === 'down'
    const sorted = [...reported].sort((a, b) => (lowerIsBetter ? a.value - b.value : b.value - a.value))
    const n = reported.length
    const target = finite(metric.target) ? Number(metric.target) : null
    out.push({
      metric,
      n,
      onlyOne: n === 1,
      target,
      rows: sorted.map((r, index) => {
        // Rank 1 is the best figure. The percentile is the share of the other
        // branches this one beats, so a lone figure has none.
        const percentile = n > 1 ? Math.round(((n - 1 - index) / (n - 1)) * 100) : null
        const gap = target == null ? null : lowerIsBetter ? target - r.value : r.value - target
        return {
          branchId: r.branch.id,
          branch: r.branch,
          value: r.value,
          rank: index + 1,
          percentile,
          gap,
          ahead: gap == null ? null : gap >= 0,
        }
      }),
    })
  }
  return out
}

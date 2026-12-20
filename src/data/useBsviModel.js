import { useMemo } from 'react'
import { useData } from './DataProvider'
import { useGovernance } from './GovernanceProvider'
import { useLiveShared } from '../lib/useLive'
import { useMonthSource } from './monthSource'
import { branchRollup, summarise } from './analytics'
import { DEFAULT_WEIGHTS, bsviIndicators, compositeIndex, dimensionSummary, sovView } from './bsvi'

/**
 * One BSVI model for every screen that reads the framework, so the diagnosis
 * page, the cycle page and the home spine can never disagree: same month, same
 * scope, same weights, same numbers.
 */
export function useBsviModel() {
  const { branches, metrics, months, month, setMonth, loading, plans } = useData()
  const { reviews, audit, settings, visibleBranchIds } = useGovernance()
  const defsQ = useLiveShared('metric_definitions')
  const configQ = useLiveShared('bsvi_config')

  const allowed = useMemo(() => new Set(visibleBranchIds || []), [visibleBranchIds])

  const scopeRows = useMemo(() => {
    if (!month) return []
    return branchRollup(branches, metrics, month).filter((r) => allowed.has(r.id))
  }, [branches, metrics, month, allowed])

  const weights = useMemo(() => {
    const row = (configQ.data || []).find((r) => r.id === 'main')
    return row?.weights ? { ...DEFAULT_WEIGHTS, ...row.weights } : DEFAULT_WEIGHTS
  }, [configQ.data])

  // Where this month's rows came from, per branch in scope. The indicators
  // carry it, and the composite prints it beside the score.
  const src = useMonthSource()
  const sourceCounts = useMemo(() => {
    const rows = (src.rowsFor(month) || []).filter((r) => allowed.has(r.id))
    return {
      entries: rows.filter((r) => r.source === 'entries').length,
      imported: rows.filter((r) => r.source === 'imported').length,
    }
  }, [src, month, allowed])

  const indicators = useMemo(
    () =>
      bsviIndicators({
        month,
        branchRows: scopeRows,
        metrics,
        plans,
        reviews,
        audit,
        metricDefs: defsQ.data || [],
        months,
        sourceCounts,
      }),
    [month, scopeRows, metrics, plans, reviews, audit, months, defsQ.data, sourceCounts],
  )

  const summary = useMemo(() => dimensionSummary(indicators), [indicators])
  const composite = useMemo(() => compositeIndex(summary, weights), [summary, weights])
  const sov = useMemo(() => sovView(indicators), [indicators])
  const totals = useMemo(() => summarise(scopeRows), [scopeRows])

  return {
    month,
    months,
    setMonth,
    loading,
    scopeRows,
    indicators,
    summary,
    composite,
    sov,
    totals,
    weights,
    plans,
    reviews,
    settings,
  }
}

export default useBsviModel

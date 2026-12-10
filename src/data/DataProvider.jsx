import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { useLiveShared } from '../lib/useLive'
import { monthsOf } from './analytics'

const DataContext = createContext(null)

export function DataProvider({ children }) {
  const branchesQ = useLiveShared('branches', { order: 'nameEn' })
  const metricsQ = useLiveShared('branch_metrics', { limit: 1000 })
  const plansQ = useLiveShared('action_plans', { order: '-dueDate' })

  const branches = branchesQ.data || []
  const metrics = metricsQ.data || []
  const plans = plansQ.data || []

  const months = useMemo(() => monthsOf(metrics), [metrics])
  const [month, setMonth] = useState(null)
  // The period must exist on the render before the effect below runs, and when
  // rows arrive after mount. Derive it; do not wait for a state update.
  const activeMonth = month && months.includes(month) ? month : months[months.length - 1] || null
  if (typeof window !== 'undefined') window.__pvmDiag = { metrics: metrics.length, months: months.length, month: activeMonth }

  useEffect(() => {
    if (!month && months.length) setMonth(months[months.length - 1])
    if (month && months.length && !months.includes(month)) setMonth(months[months.length - 1])
  }, [month, months])

  const value = useMemo(
    () => ({
      loading: branchesQ.loading || metricsQ.loading,
      error: branchesQ.error || metricsQ.error || plansQ.error,
      refetch: () => {
        branchesQ.refetch?.()
        metricsQ.refetch?.()
        plansQ.refetch?.()
      },
      branches,
      metrics,
      plans,
      months,
      latestMonth: months[months.length - 1] || null,
      previousMonth: months.length > 1 ? months[months.length - 2] : null,
      month: activeMonth,
      setMonth,
    }),
    [branches, metrics, plans, months, activeMonth, branchesQ.loading, metricsQ.loading, branchesQ.error, metricsQ.error, plansQ.error],
  )

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export function useData() {
  const ctx = useContext(DataContext)
  if (!ctx) throw new Error('useData must be used inside DataProvider')
  return ctx
}

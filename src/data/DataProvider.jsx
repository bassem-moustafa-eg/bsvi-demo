import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { useLiveShared } from '../lib/useLive'
import { monthsOf, monthsWithData } from './analytics'

const DataContext = createContext(null)

export function DataProvider({ children }) {
  const branchesQ = useLiveShared('branches', { order: 'nameEn' })
  const metricsQ = useLiveShared('branch_metrics', { limit: 1000 })
  const plansQ = useLiveShared('action_plans', { order: '-dueDate' })

  const branches = branchesQ.data || []
  const metrics = metricsQ.data || []
  const plans = plansQ.data || []

  const months = useMemo(() => monthsOf(metrics), [metrics])
  // The period the screens open on: the latest month that carries a figure, so
  // nobody lands on an empty month and reads a screen of dashes.
  const defaultMonth = useMemo(() => {
    const filled = monthsWithData(metrics)
    return filled.length ? filled[filled.length - 1] : months[months.length - 1] || null
  }, [metrics, months])
  const [month, setMonth] = useState(null)
  // The period must exist on the render before the effect below runs, and when
  // rows arrive after mount. Derive it; do not wait for a state update.
  const activeMonth = month && months.includes(month) ? month : defaultMonth
  if (typeof window !== 'undefined') window.__pvmDiag = { metrics: metrics.length, months: months.length, month: activeMonth }

  useEffect(() => {
    if (!month && defaultMonth) setMonth(defaultMonth)
    if (month && months.length && !months.includes(month)) setMonth(defaultMonth)
  }, [month, months, defaultMonth])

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
      defaultMonth,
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

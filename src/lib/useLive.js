import { useCallback, useEffect, useRef, useState } from 'react'
import { select, subscribe } from './store'

/**
 * A list that re-reads when its collection changes.
 * Same shape the screens expect: { data, loading, error, refetch }.
 */
function useList(collection, opts = {}) {
  const { filters, limit, order } = opts
  const filtersKey = JSON.stringify(filters || {})
  const filtersRef = useRef(filters)
  filtersRef.current = filters
  const [state, setState] = useState({ data: [], loading: true, error: null })

  const read = useCallback(() => {
    try {
      const data = select(collection, filtersRef.current, { limit, order })
      setState({ data, loading: false, error: null })
      return data
    } catch (error) {
      setState({ data: [], loading: false, error })
      return []
    }
  }, [collection, limit, order])

  useEffect(() => {
    let alive = true
    const run = () => { if (alive) read() }
    run()
    const sub = subscribe(collection, run)
    return () => {
      alive = false
      sub.unsubscribe()
    }
  }, [read, collection, filtersKey])

  return { ...state, refetch: read }
}

export const useLiveShared = useList
export const useLive = useList
export default useLiveShared

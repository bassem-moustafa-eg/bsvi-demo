import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/backend'
import { setSectorWords } from '../i18n/sectorWords'
import { sectorById } from './sectorProfiles'
import { readSectorPref } from '../lib/sectorPref'
import { useLocale } from '../i18n/LocaleProvider'

/**
 * The sector a company was created under. Everything a sector decides lives on
 * the sector row: the metric registry with its formulas, units and targets, the
 * branch-health weights, the early-warning thresholds, the words the company
 * uses and the report set. Postgres returns only the caller's own tenant row,
 * so a company can never read another company's sector assignment.
 */
const Ctx = createContext({
  tenant: null,
  sector: null,
  metrics: [],
  terminology: {},
  weights: null,
  thresholds: null,
  primary: null,
  ready: false,
})

export function SectorProvider({ children }) {
  const [tenant, setTenant] = useState(null)
  const [sector, setSector] = useState(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let live = true
    ;(async () => {
      try {
        const { data: rows } = await supabase.from('tenants').select('*').limit(1)
        const row = rows?.[0] || null
        let sec = null
        if (row?.sector_id) {
          const { data: found } = await supabase.from('sectors').select('*').eq('id', row.sector_id).limit(1)
          sec = found?.[0] || null
        }
        if (!live) return
        setTenant(row)
        setSector(sec)
        // The company's own words, with the chosen sector's words over them:
        // picking "restaurants" should say outlet everywhere, not branch.
        const profile = sectorById(readSectorPref())
        setSectorWords({ ...(sec?.terminology || {}), ...(profile?.words || {}) })
      } catch {
        /* a company with no sector row keeps the base behaviour */
      } finally {
        if (live) setReady(true)
      }
    })()
    return () => {
      live = false
    }
  }, [])

  const value = useMemo(() => {
    const metrics = Array.isArray(sector?.metrics) ? sector.metrics : []
    return {
      tenant,
      sector,
      ready,
      metrics,
      terminology: sector?.terminology || {},
      weights: sector?.weights || null,
      thresholds: sector?.thresholds || null,
      primary: metrics.find((m) => m.dimension === 'S') || metrics[0] || null,
    }
  }, [tenant, sector, ready])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const useSector = () => useContext(Ctx)

/** The company's own word for a thing, falling back to the generic one. */
export function useTerm(key, fallback) {
  const { terminology } = useSector()
  const { lang } = useLocale()
  // A sector carries its words in both languages. Asking for one word must
  // never hand an Arabic reader the English word, so the language decides
  // which field is read and the caller's own fallback covers a missing one.
  const arabic = lang === 'ar' ? terminology?.[`${key}Ar`] : null
  return arabic || terminology?.[key] || fallback
}

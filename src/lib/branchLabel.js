import { useCallback } from 'react'
import { useData } from '../data/DataProvider'
import { useLocale } from '../i18n/LocaleProvider'

/**
 * One way to print a branch name.
 *
 * A branch label must come from the branch record itself, in the reader's
 * language, so the same branch reads the same way on every screen and an
 * English name written onto an old entry can never drift from the record.
 * `fallback` is used only when the id matches no branch at all.
 */
export function useBranchLabel() {
  const { branches } = useData()
  const { pick } = useLocale()
  return useCallback(
    (id, fallback) => {
      const key = String(id || '').replace(/^branches:/, '')
      const branch = (branches || []).find((b) => String(b.id).replace(/^branches:/, '') === key)
      if (branch) return pick(branch, 'name') || branch.nameEn || branch.name || key
      return fallback || key || '—'
    },
    [branches, pick],
  )
}

export default useBranchLabel

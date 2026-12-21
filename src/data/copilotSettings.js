import { useCallback, useState } from 'react'
import { db } from '../lib/db'
import { saveOutcome, classifySaveError } from '../lib/store'
import { useLiveShared } from '../lib/useLive'

/**
 * Whether the assistant may send anything to a model provider at all.
 *
 * Technical access to a provider is not permission to send a company's figures
 * to it. The switch lives in one record the company admin owns; when it is off
 * the assistant still answers, from PVM's own figures and nothing else.
 */

export const AI_SETTINGS = 'ai_settings'
const DOC = 'main'
const WRITE = { visibleTo: 'public', writableBy: 'anyone' }

export const DEFAULT_SETTINGS = {
  id: DOC,
  providerEnabled: true,
  provider: 'groq',
  model: 'openai/gpt-oss-120b',
  note: 'Fictional demo data only while the provider is under test',
}

export function useAiSettings() {
  const { data, loading, refetch } = useLiveShared(AI_SETTINGS, { limit: 5 })
  const [saving, setSaving] = useState(false)
  const row = (data || []).find((r) => r.id === DOC) || null
  const settings = { ...DEFAULT_SETTINGS, ...(row || {}) }

  const setEnabled = useCallback(
    async (providerEnabled, who, provider, model) => {
      setSaving(true)
      try {
        const doc = {
          ...settings,
          id: DOC,
          providerEnabled,
          provider: provider || settings.provider || DEFAULT_SETTINGS.provider,
          model: model || settings.model || DEFAULT_SETTINGS.model,
          updatedAt: new Date().toISOString(),
          updatedBy: who || '',
        }
        const outcome = await saveOutcome(db.upsertShared(AI_SETTINGS, doc, DOC, WRITE))
        if (outcome && outcome.ok === false) return { ok: false, reason: outcome.reason || 'unknown' }
        if (refetch) refetch()
        return { ok: true }
      } catch (err) {
        return { ok: false, reason: classifySaveError(err) }
      } finally {
        setSaving(false)
      }
    },
    [settings, refetch],
  )

  return { settings, loading, saving, setEnabled }
}

export { scrubbedFacts } from './copilotTools'

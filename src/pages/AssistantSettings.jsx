import React, { useEffect, useState } from 'react'
import { Bot, Save } from 'lucide-react'
import { Badge, Grid, Kpi, PageIntro, Panel } from '../components/Ui'
import { Field, NoAccess, Notice, Select, TextInput } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { copilotCopy } from '../i18n/copilotCopy'
import { useGovernance } from '../data/GovernanceProvider'
import { useAiSettings, DEFAULT_SETTINGS } from '../data/copilotSettings'

/**
 * The assistant's settings, for the company admin.
 *
 * Two things live here: whether the assistant may send anything to a model
 * provider at all, and which provider and model it would use. The switch is
 * stored in the company's own record and read by the assistant on every answer,
 * so turning it off takes effect without a rebuild. The key itself never
 * appears on this screen: it belongs to the server, and this page only says
 * where it lives.
 */

const PROVIDERS = [
  { id: 'groq', label: 'Groq', models: ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'] },
  { id: 'openrouter', label: 'OpenRouter', models: ['nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free', 'nvidia/nemotron-3-ultra-550b-a55b:free', 'google/gemma-4-26b-a4b-it:free'] },
]

export default function AssistantSettings() {
  const { t, lang } = useLocale()
  const { can, superAdmin, me } = useGovernance()
  const { settings, loading, saving, setEnabled } = useAiSettings()

  const [enabled, setEnabledState] = useState(true)
  const [provider, setProvider] = useState(DEFAULT_SETTINGS.provider)
  const [model, setModel] = useState(DEFAULT_SETTINGS.model)
  const [notice, setNotice] = useState(null)
  const [dirty, setDirty] = useState(false)

  const c = (key) => copilotCopy[lang]?.[key] || copilotCopy.en[key] || key
  const mayEdit = can('organization.edit') || superAdmin

  useEffect(() => {
    if (loading) return
    setEnabledState(settings.providerEnabled !== false)
    setProvider(settings.provider || DEFAULT_SETTINGS.provider)
    setModel(settings.model || DEFAULT_SETTINGS.model)
    setDirty(false)
  }, [loading, settings.providerEnabled, settings.provider, settings.model])

  if (!mayEdit) return <NoAccess title={c('cp.title')} hint={c('cp.adminOnly')} />

  const models = (PROVIDERS.find((p) => p.id === provider) || PROVIDERS[0]).models

  const save = async (next = {}) => {
    const value = { providerEnabled: next.providerEnabled == null ? enabled : next.providerEnabled, provider: next.provider || provider, model: next.model || model }
    setNotice(null)
    const result = await setEnabled(value.providerEnabled, me && me.id, value.provider, value.model)
    if (!result.ok) {
      setNotice({ tone: 'neg', text: `${c('cp.saveFailed')} (${result.reason})` })
      return
    }
    setDirty(false)
    setNotice({ tone: 'pos', text: c('cp.saved') })
  }

  return (
    <div className="rise">
      <PageIntro title={c('cp.settingsTitle')} subtitle={c('cp.settingsSub')}>
        <div className="flex items-center gap-2">
          <Badge tone={enabled ? 'pos' : 'neg'}>{enabled ? c('cp.providerOn') : c('cp.providerOff')}</Badge>
          <button
            type="button"
            className="btn btn-primary"
            disabled={saving || !dirty}
            onClick={() => save()}
          >
            <Save size={14} /> {saving ? c('cp.saving') : c('cp.save')}
          </button>
        </div>
      </PageIntro>

      {notice ? (
        <Notice tone={notice.tone === 'neg' ? 'neg' : 'pos'} className="mb-3">
          {notice.text}
        </Notice>
      ) : null}

      <Grid cols={3}>
        <Kpi label={c('cp.kpi.state')} value={enabled ? c('cp.providerOn') : c('cp.providerOff')} tone={enabled ? 'pos' : 'neg'} />
        <Kpi label={c('cp.kpi.provider')} value={provider === 'groq' ? 'Groq' : 'OpenRouter'} />
        <Kpi label={c('cp.kpi.model')} value={<span className="num text-[13px]">{model}</span>} />
      </Grid>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel title={c('cp.provider')} hint={c('cp.providerHint')}>
          <div className="space-y-3">
            <label className="flex items-start gap-2 rounded-lg border border-[var(--line)] p-3">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={enabled}
                onChange={(e) => {
                  setEnabledState(e.target.checked)
                  setDirty(true)
                }}
              />
              <span>
                <span className="block text-[12.5px] font-semibold text-[var(--ink)]">{c('cp.enableLabel')}</span>
                <span className="block text-[11.5px] text-[var(--muted)]">{c('cp.enableHint')}</span>
              </span>
            </label>

            <Field label={c('cp.providerField')} hint={c('cp.providerFieldHint')}>
              <Select
                value={provider}
                onChange={(e) => {
                  const next = e.target.value
                  const nextModel = (PROVIDERS.find((p) => p.id === next) || PROVIDERS[0]).models[0]
                  setProvider(next)
                  setModel(nextModel)
                  setDirty(true)
                }}
              >
                {PROVIDERS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label={c('cp.modelField')} hint={c('cp.modelFieldHint')}>
              <Select
                value={model}
                onChange={(e) => {
                  setModel(e.target.value)
                  setDirty(true)
                }}
              >
                {models.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </Select>
            </Field>

            <TextInput
              value={model}
              onChange={(e) => {
                setModel(e.target.value)
                setDirty(true)
              }}
              placeholder={c('cp.modelField')}
              className="num"
            />

            <p className="text-[11.5px] text-[var(--muted)]">{c('cp.keyNote')}</p>
          </div>
        </Panel>

        <Panel title={c('cp.howTitle')} hint={c('cp.howHint')}>
          <ul className="list-disc space-y-1.5 ps-5 text-[12px] leading-relaxed text-[var(--ink-soft)]">
            <li>{c('cp.how1')}</li>
            <li>{c('cp.how2')}</li>
            <li>{c('cp.how3')}</li>
            <li>{c('cp.how4')}</li>
          </ul>
          <div className="mt-3 rounded-lg border border-[var(--line)] bg-[var(--surface-2)] p-2.5 text-[11.5px] text-[var(--muted)]">
            <div className="flex items-center gap-1.5 text-[var(--ink)]">
              <Bot size={13} /> {c('cp.foot')}
            </div>
          </div>
        </Panel>
      </div>
    </div>
  )
}

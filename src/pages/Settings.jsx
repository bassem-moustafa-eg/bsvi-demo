import React, { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, RotateCcw, Save, ShieldCheck } from 'lucide-react'
import { Card, PageIntro, Panel, Segmented } from '../components/Ui'
import { NoAccess, Notice, Field } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { useGovernance } from '../data/GovernanceProvider'
import { db } from '../lib/db'
import { INDUSTRIES } from '../data/governance'
import {
  DEFAULT_CONFIG,
  LANGUAGE_POLICIES,
  REPORTING_PERIODS,
  TIMEZONES,
  readConfig,
} from '../data/platform'

function Switch({ checked, onChange, disabled, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative w-9 h-5 rounded-full transition-colors shrink-0 ${
        disabled ? 'opacity-50 cursor-not-allowed' : ''
      } ${checked ? 'bg-[var(--teal)]' : 'bg-[var(--line-strong)]'}`}
    >
      <span
        className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow-sm transition-all ${
          checked ? 'start-[18px]' : 'start-0.5'
        }`}
      />
    </button>
  )
}

function Row({ label, hint, children }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5 border-b border-[#eef2f6] last:border-0">
      <div className="min-w-0">
        <div className="text-[12px] font-medium text-[var(--ink)]">{label}</div>
        {hint ? <div className="text-[10.5px] text-[var(--muted)] mt-0.5 leading-snug">{hint}</div> : null}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

export default function Settings() {
  const { t, fmt, pick } = useLocale()
  const { settings, can, me, logEvent, refetch, loading } = useGovernance()
  const cfg = useMemo(() => readConfig(settings), [settings])

  const [draft, setDraft] = useState(() => ({ ...cfg }))
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    setDraft({ ...cfg })
  }, [cfg])

  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(cfg), [draft, cfg])
  const canEdit = can('configuration.edit')

  const set = (patch) => {
    setDraft((d) => ({ ...d, ...patch }))
    setSaved(false)
  }
  const setNested = (key, patch) => setDraft((d) => ({ ...d, [key]: { ...d[key], ...patch } }))

  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      await db.updateShared('governance_settings', settings.id || 'main', {
        timezone: draft.timezone,
        reportingPeriod: draft.reportingPeriod,
        languagePolicy: draft.languagePolicy,
        alertThresholds: draft.alertThresholds,
        retention: draft.retention,
        ai: draft.ai,
        privacy: draft.privacy,
      })
      await logEvent({
        action: 'configuration.updated',
        resourceType: 'configuration',
        resourceId: settings.id || 'main',
        target: t('nav.settings'),
        detail: `thresholds par ${draft.alertThresholds.par}% / collection ${draft.alertThresholds.collection}%; retention audit ${draft.retention.auditDays}d; ai ${draft.ai.enabled ? 'on' : 'off'}`,
      })
      refetch?.()
      setSaved(true)
    } catch (err) {
      setError(err?.say || t('gov.writeBlocked'))
    } finally {
      setBusy(false)
    }
  }

  if (!can('configuration.view')) {
    return (
      <div className="rise">
        <PageIntro title={t('nav.settings')} subtitle={t('cfg.sub')} />
        <NoAccess title={t('gov.noAccessTitle')} hint={t('gov.noAccessBody', { role: me ? pick(me, 'name') : '—' })} />
      </div>
    )
  }

  const industryLabel = (id) => {
    const ind = INDUSTRIES.find((i) => i.id === id)
    return ind ? pick(ind, 'label') : id || '—'
  }

  return (
    <div className="rise">
      <PageIntro title={t('nav.settings')} subtitle={t('cfg.sub')}>
        <button
          type="button"
          className="btn"
          onClick={() => {
            setDraft({ ...DEFAULT_CONFIG })
            setSaved(false)
          }}
          disabled={!canEdit || busy}
        >
          <RotateCcw size={13} />
          {t('cfg.reset')}
        </button>
        <button type="button" className="btn btn-primary" onClick={save} disabled={!canEdit || busy || !dirty}>
          <Save size={13} />
          {busy ? t('common.saving') : t('common.save')}
        </button>
      </PageIntro>

      {!canEdit ? <Notice className="mb-3">{t('cfg.readOnly')}</Notice> : null}
      {saved && !dirty ? (
        <div className="mb-3 flex items-center gap-2 rounded-[var(--radius-sm)] border border-[rgba(14,159,110,0.22)] bg-[var(--pos-soft)] px-3 py-2 text-[11.5px] text-[#0a7a54]">
          <Check size={13} /> {t('cfg.saved')}
        </div>
      ) : null}
      {error ? <Notice tone="warn" className="mb-3">{error}</Notice> : null}

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_320px] gap-3 items-start">
        <div className="space-y-3">
          <Panel title={t('cfg.tenantProfile')} hint={t('cfg.tenantProfileHint')}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label={t('cfg.industry')}>
                <select
                  className="input w-full"
                  value={settings.industry || 'microfinance'}
                  disabled
                  title={t('cfg.industryLocked')}
                >
                  <option value={settings.industry || 'microfinance'}>{industryLabel(settings.industry)}</option>
                </select>
              </Field>
              <Field label={t('cfg.subIndustry')}>
                <input className="input w-full" value={settings.subIndustry || '—'} disabled />
              </Field>
              <Field label={t('cfg.businessModel')}>
                <input className="input w-full" value={settings.businessModel || '—'} disabled />
              </Field>
              <Field label={t('cfg.baseCurrency')}>
                <input className="input w-full" value={settings.baseCurrency || 'EGP'} disabled />
              </Field>
              <Field label={t('cfg.reportingCurrency')}>
                <input className="input w-full" value={settings.reportingCurrency || 'EGP'} disabled />
              </Field>
              <Field label={t('cfg.fiscalYear')}>
                <input className="input w-full num" value={settings.fiscalYearStart || '01-01'} disabled />
              </Field>
              <Field label={t('cfg.timezone')}>
                <select className="input w-full" value={draft.timezone} onChange={(e) => set({ timezone: e.target.value })} disabled={!canEdit}>
                  {TIMEZONES.map((tz) => (
                    <option key={tz.id} value={tz.id}>
                      {tz.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t('cfg.reportingPeriod')}>
                <select
                  className="input w-full"
                  value={draft.reportingPeriod}
                  onChange={(e) => set({ reportingPeriod: e.target.value })}
                  disabled={!canEdit}
                >
                  {REPORTING_PERIODS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {pick(p, 'label')}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <p className="text-[10.5px] text-[var(--muted)] mt-2.5 leading-relaxed">
              {t('cfg.industryLockedHint')}{' '}
              <Link to="/admin/organization" className="text-[var(--navy)] font-medium underline decoration-[var(--line-strong)]">
                {t('cfg.openOrganization')}
              </Link>
            </p>
          </Panel>

          <Panel title={t('cfg.thresholds')} hint={t('cfg.thresholdsHint')}>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Field label={t('cfg.parThreshold')} hint={t('cfg.parThresholdHint')}>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="100"
                  className="input w-full num"
                  value={draft.alertThresholds.par}
                  onChange={(e) => setNested('alertThresholds', { par: +e.target.value })}
                  disabled={!canEdit}
                />
              </Field>
              <Field label={t('cfg.collectionFloor')} hint={t('cfg.collectionFloorHint')}>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="100"
                  className="input w-full num"
                  value={draft.alertThresholds.collection}
                  onChange={(e) => setNested('alertThresholds', { collection: +e.target.value })}
                  disabled={!canEdit}
                />
              </Field>
              <Field label={t('cfg.marginGap')} hint={t('cfg.marginGapHint')}>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="50"
                  className="input w-full num"
                  value={draft.alertThresholds.marginGap}
                  onChange={(e) => setNested('alertThresholds', { marginGap: +e.target.value })}
                  disabled={!canEdit}
                />
              </Field>
            </div>
          </Panel>

          <Panel title={t('cfg.aiPolicy')} hint={t('cfg.aiPolicyHint')}>
            <Row label={t('cfg.aiEnabled')} hint={t('cfg.aiEnabledHint')}>
              <Switch
                label={t('cfg.aiEnabled')}
                checked={!!draft.ai.enabled}
                onChange={(v) => setNested('ai', { enabled: v })}
                disabled={!canEdit}
              />
            </Row>
            <Row label={t('cfg.aiLogging')} hint={t('cfg.aiLoggingHint')}>
              <Switch
                label={t('cfg.aiLogging')}
                checked={!!draft.ai.logging}
                onChange={(v) => setNested('ai', { logging: v })}
                disabled={!canEdit}
              />
            </Row>
            <Row label={t('cfg.aiStorePrompts')} hint={t('cfg.aiStorePromptsHint')}>
              <Switch label={t('cfg.aiStorePrompts')} checked={false} onChange={() => {}} disabled />
            </Row>
            <Row label={t('cfg.aiScope')} hint={t('cfg.aiScopeHint')}>
              <Switch label={t('cfg.aiScope')} checked onChange={() => {}} disabled />
            </Row>
          </Panel>

          <Panel title={t('cfg.retention')} hint={t('cfg.retentionHint')}>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Field label={t('cfg.retentionPerformance')}>
                <input
                  type="number"
                  min="0"
                  className="input w-full num"
                  value={draft.retention.performanceMonths}
                  onChange={(e) => setNested('retention', { performanceMonths: +e.target.value })}
                  disabled={!canEdit}
                />
              </Field>
              <Field label={t('cfg.retentionAudit')}>
                <input
                  type="number"
                  min="0"
                  className="input w-full num"
                  value={draft.retention.auditDays}
                  onChange={(e) => setNested('retention', { auditDays: +e.target.value })}
                  disabled={!canEdit}
                />
              </Field>
              <Field label={t('cfg.retentionReview')}>
                <input
                  type="number"
                  min="0"
                  className="input w-full num"
                  value={draft.retention.reviewDays}
                  onChange={(e) => setNested('retention', { reviewDays: +e.target.value })}
                  disabled={!canEdit}
                />
              </Field>
            </div>
            <Notice tone="warn" className="mt-3">{t('cfg.retentionNote')}</Notice>
          </Panel>

          <Panel title={t('cfg.privacy')} hint={t('cfg.privacyHint')}>
            <Field label={t('cfg.activityWindow')} hint={t('cfg.activityWindowHint')} className="max-w-xs">
              <input
                type="number"
                min="0"
                className="input w-full num"
                value={draft.privacy.activityDays}
                onChange={(e) => setNested('privacy', { activityDays: +e.target.value })}
                disabled={!canEdit}
              />
            </Field>
            <Row label={t('cfg.pii')} hint={t('cfg.piiHint')}>
              <Switch
                label={t('cfg.pii')}
                checked={!!draft.privacy.piiMinimisation}
                onChange={(v) => setNested('privacy', { piiMinimisation: v })}
                disabled={!canEdit}
              />
            </Row>
          </Panel>
        </div>

        <div className="space-y-3">
          <Card className="p-3.5">
            <div className="flex items-center gap-2 mb-2">
              <ShieldCheck size={14} className="text-[var(--teal)]" />
              <span className="text-[12px] font-semibold text-[var(--navy)]">{t('cfg.appliedTitle')}</span>
            </div>
            <ul className="space-y-2">
              {['cfg.applied1', 'cfg.applied2', 'cfg.applied3', 'cfg.applied4', 'cfg.applied5'].map((k) => (
                <li key={k} className="flex gap-2 text-[11px] text-[var(--muted)] leading-relaxed">
                  <span className="mt-1.5 w-1 h-1 rounded-full bg-[var(--teal)] shrink-0" />
                  {t(k)}
                </li>
              ))}
            </ul>
          </Card>

          <Card className="p-3.5">
            <div className="kicker mb-2">{t('cfg.current')}</div>
            <dl className="space-y-1.5 text-[11.5px]">
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--muted)]">{t('cfg.thresholds')}</dt>
                <dd className="num text-[var(--navy)] font-medium">
                  {fmt.pct(cfg.alertThresholds.par, 0)} / {fmt.pct(cfg.alertThresholds.collection, 0)}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--muted)]">{t('cfg.timezone')}</dt>
                <dd className="text-[var(--navy)] font-medium truncate">{cfg.timezone}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--muted)]">{t('cfg.reportingPeriod')}</dt>
                <dd className="text-[var(--navy)] font-medium">
                  {pick(REPORTING_PERIODS.find((p) => p.id === cfg.reportingPeriod) || REPORTING_PERIODS[0], 'label')}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--muted)]">{t('cfg.aiEnabled')}</dt>
                <dd className="text-[var(--navy)] font-medium">{cfg.ai.enabled ? t('common.on') : t('common.off')}</dd>
              </div>
            </dl>
            <div className="mt-3 pt-2.5 border-t border-[var(--line)]">
              <Link to="/admin/tenant" className="text-[11.5px] font-medium text-[var(--navy)] hover:underline">
                {t('cfg.toTenant')}
              </Link>
            </div>
          </Card>

          <Card className="p-3.5">
            <div className="kicker mb-1.5">{t('cfg.languagePolicy')}</div>
            <Segmented
              options={LANGUAGE_POLICIES.map((p) => ({ value: p.id, label: pick(p, 'label').split('—')[0].trim() }))}
              value={draft.languagePolicy}
              onChange={(v) => canEdit && set({ languagePolicy: v })}
            />
            <p className="text-[10.5px] text-[var(--muted)] mt-2 leading-relaxed">{t('cfg.languagePolicyHint')}</p>
          </Card>
        </div>
      </div>
    </div>
  )
}

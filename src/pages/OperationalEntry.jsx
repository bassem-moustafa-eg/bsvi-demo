import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Paperclip, Plus, Save, Send, Trash2 } from 'lucide-react'
import { Card, PageIntro, Panel } from '../components/Ui'
import { Field, NoAccess, Notice, Select, TextInput } from '../components/GovUi'
import { ValidationList } from '../components/FinRecord'
import { useLocale } from '../i18n/LocaleProvider'
import { useFinance } from '../data/FinanceProvider'
import { OP_CATEGORIES, OP_UNITS, opCategoryById, validateOperational } from '../data/finance'

export default function OperationalEntry() {
  const { t, fmt, pick } = useLocale()
  const navigate = useNavigate()
  const {
    can,
    me,
    branches,
    visibleBranchIds,
    months,
    settings,
    saveOperational,
    decideOperational,
    uploadEvidence,
    busy,
  } = useFinance()

  const [draft, setDraft] = useState({
    category: 'dailyActivity',
    branchId: '',
    period: new Date().toISOString().slice(0, 7),
    value: '',
    unit: 'op.unit.transactions',
    source: '',
    note: '',
    attachments: [],
  })
  const [touched, setTouched] = useState(false)
  const [message, setMessage] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [saved, setSaved] = useState(null)

  // Viewing the operational entry screen is a view right; saving is not.
  const canEnter = can('operations.enter')
  const allowed = canEnter || can('operations.view')

  const scopedBranches = (branches || []).filter(
    (b) => (visibleBranchIds || []).includes(b.id) && b.status !== 'deactivated' && b.status !== 'archived',
  )
  const periodOptions = useMemo(() => {
    const set = new Set(months || [])
    set.add(draft.period)
    return [...set].sort()
  }, [months, draft.period])

  const validation = validateOperational(draft, { visibleBranchIds })
  const meta = opCategoryById(draft.category)

  const patch = (next) => {
    setDraft((d) => ({ ...d, ...next }))
    setTouched(true)
  }

  const compose = () => ({
    ...draft,
    value: Number(draft.value),
    branchName: pick(scopedBranches.find((b) => b.id === draft.branchId) || {}, 'name'),
  })

  const onSave = async () => {
    const result = await saveOperational(compose())
    if (!result.ok) {
      setMessage({ tone: 'neg', text: t(`fc.v.${result.error.code}`, result.error.vars) })
      return
    }
    setSaved({ id: result.id, ref: result.ref })
    setMessage({ tone: 'pos', text: t('fc.opSaved') })
  }

  const onSubmit = async () => {
    if (validation.errors.length) return
    let target = saved
    if (!target) {
      const result = await saveOperational(compose())
      if (!result.ok) {
        setMessage({ tone: 'neg', text: t(`fc.v.${result.error.code}`, result.error.vars) })
        return
      }
      target = { id: result.id, ref: result.ref }
      setSaved(target)
    }
    const decided = await decideOperational(
      {
        id: target.id,
        ref: target.ref,
        status: 'draft',
        createdBy: me?.id,
        approvals: [],
        history: [],
        version: 1,
      },
      'submit',
      '',
    )
    if (!decided.ok) {
      setMessage({ tone: 'neg', text: t(`fc.v.${decided.error.code}`, decided.error.vars) })
      return
    }
    navigate('/finance/records?tab=operational')
  }

  const onUpload = async (file) => {
    if (!file) return
    setUploading(true)
    try {
      const url = await uploadEvidence(file)
      patch({ attachments: [...(draft.attachments || []), { name: file.name, url }] })
    } catch (err) {
      setMessage({ tone: 'neg', text: err.message })
    } finally {
      setUploading(false)
    }
  }

  if (!allowed) return <NoAccess title={t('fc.noPermTitle')} hint={t('fc.noPermHint')} />

  return (
    <div className="rise">
      <fieldset disabled={!canEnter} className="contents">
      {!canEnter ? <Notice tone="info">{t('gov.viewOnly')}</Notice> : null}
      <PageIntro title={t('fc.opNew')} subtitle={t('fc.opSub')}>
        <button type="button" className="btn !h-8 !text-[11.5px]" onClick={() => navigate('/finance/records?tab=operational')}>
          <ArrowLeft size={13} className="rtl-flip" /> {t('fc.back')}
        </button>
      </PageIntro>

      {message ? <Notice tone={message.tone === 'pos' ? 'info' : 'warn'}>{message.text}</Notice> : null}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3 mt-3">
        <div className="xl:col-span-2">
          <Panel title={t('fc.opNew')} hint={t('fc.demoNote')}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label={t('fc.opCategory')}>
                <Select
                  value={draft.category}
                  onChange={(e) => {
                    const cat = opCategoryById(e.target.value)
                    patch({ category: e.target.value, unit: cat ? cat.unitKey : draft.unit })
                  }}
                  options={OP_CATEGORIES.map((c) => ({ value: c.id, label: t(c.labelKey) }))}
                />
              </Field>
              <Field label={t('fc.f.branch')} hint={t('fc.scopeNote')}>
                <Select
                  value={draft.branchId}
                  onChange={(e) => patch({ branchId: e.target.value })}
                  options={[
                    { value: '', label: '—' },
                    ...scopedBranches.map((b) => ({ value: b.id, label: `${b.code || ''} · ${pick(b, 'name')}` })),
                  ]}
                />
              </Field>
              <Field label={t('fc.f.period')}>
                <Select
                  value={draft.period}
                  onChange={(e) => patch({ period: e.target.value })}
                  options={periodOptions.map((m) => ({ value: m, label: fmt.monthLabel(m) }))}
                />
              </Field>
              <Field label={t('fc.opValue')}>
                <TextInput type="number" inputMode="decimal" value={draft.value} onChange={(e) => patch({ value: e.target.value })} />
              </Field>
              <Field label={t('fc.opUnit')}>
                <Select value={draft.unit} onChange={(e) => patch({ unit: e.target.value })} options={OP_UNITS.map((u) => ({ value: u, label: t(u) }))} />
              </Field>
              <Field label={t('fc.opSource')}>
                <TextInput value={draft.source} onChange={(e) => patch({ source: e.target.value })} />
              </Field>
              <Field label={t('fc.opNote')} className="sm:col-span-2">
                <textarea
                  className="input w-full min-h-[70px]"
                  value={draft.note}
                  onChange={(e) => patch({ note: e.target.value })}
                  aria-label={t('fc.opNote')}
                />
              </Field>
            </div>

            <div className="mt-4">
              <p className="kicker mb-1.5">{t('fc.attachments')}</p>
              {(draft.attachments || []).map((file) => (
                <div key={file.url} className="flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--line)] px-2.5 py-1.5 mb-1.5">
                  <Paperclip size={12} className="text-[var(--muted)] shrink-0" />
                  <a href={file.url} target="_blank" rel="noreferrer" className="text-[11.5px] text-[#1d4ed8] truncate flex-1">
                    {file.name}
                  </a>
                  <button
                    type="button"
                    onClick={() => patch({ attachments: draft.attachments.filter((f) => f.url !== file.url) })}
                    className="w-6 h-6 rounded hover:bg-[var(--neg-soft)] flex items-center justify-center text-[var(--neg)]"
                    aria-label={t('fc.removeFile')}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
              <label className="inline-flex items-center gap-2 btn !h-8 !text-[11.5px] cursor-pointer">
                <Plus size={13} />
                {uploading ? t('fc.uploading') : t('fc.addEvidence')}
                <input type="file" className="hidden" accept="image/*,.pdf,.csv" onChange={(e) => onUpload(e.target.files?.[0])} />
              </label>
              <p className="text-[10.5px] text-[var(--muted)] mt-2">{t('fc.evidenceNote')}</p>
              {meta && meta.needsEvidence ? (
                <p className="text-[10.5px] text-[var(--warn)] mt-1">{t('fc.opEvidenceNote')}</p>
              ) : null}
            </div>
          </Panel>
        </div>

        <div className="space-y-3">
          <Panel title={t('fc.preview')}>
            <div className="rounded-[var(--radius-sm)] bg-[var(--surface-2)] border border-[var(--line)] px-3 py-2.5">
              <p className="kicker">{t('fc.opValue')}</p>
              <p className="text-[19px] font-semibold text-[var(--navy)] num">
                {Number.isFinite(Number(draft.value)) && draft.value !== '' ? fmt.num1(draft.value) : '—'}
              </p>
              <p className="text-[10.5px] text-[var(--muted)]">{t(draft.unit)}</p>
            </div>
            <div className="mt-2.5">
              {touched ? <ValidationList errors={validation.errors} flags={validation.flags} t={t} /> : null}
            </div>
          </Panel>

          <Card className="p-3 space-y-2">
            <button type="button" className="btn w-full !h-9" disabled={busy} onClick={onSave}>
              <Save size={14} /> {t('fc.saveDraft')}
            </button>
            <button
              type="button"
              className="btn btn-primary w-full !h-9"
              disabled={busy || validation.errors.length > 0}
              onClick={onSubmit}
            >
              <Send size={14} /> {t('fc.opSubmit')}
            </button>
            <p className="text-[10.5px] text-[var(--muted)]">{t('fc.attributionNote')}</p>
          </Card>
        </div>
      </div>

      <p className="text-[10.5px] text-[var(--muted)] mt-3">
        {t('fc.repMeta', {
          period: fmt.monthLabel(draft.period),
          currency: settings.referenceCurrency,
          scope: draft.branchId ? (scopedBranches.find((b) => b.id === draft.branchId)?.code || '') : '—',
        })}
      </p>
      </fieldset>
    </div>
  )
}

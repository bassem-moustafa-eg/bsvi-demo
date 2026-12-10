import React, { useMemo, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  GitBranch,
  Plus,
  Search,
} from 'lucide-react'
import { Badge, Empty, Grid, Kpi, PageIntro, Panel } from '../components/Ui'
import { Field, Modal, NoAccess, Notice, Select, Tabs, TextInput } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { intelCopy } from '../i18n/intelCopy'
import { useGovernance } from '../data/GovernanceProvider'
import { useIntel } from '../data/IntelProvider'
import { useData } from '../data/DataProvider'
import { branchRollup, prevMonth, summarise } from '../data/analytics'
import { DECISION_PRIORITIES, DECISION_STATUSES, decompose, decisionOutcome, driverSignals } from '../data/decision'

const makeT = (lang) => (key, vars) => {
  const raw = intelCopy[lang]?.[key] ?? intelCopy.en[key] ?? key
  if (!vars) return raw
  return String(raw).replace(/\{(\w+)\}/g, (_, k) => (vars[k] != null ? vars[k] : `{${k}}`))
}

const statusTone = (id) => {
  const meta = DECISION_STATUSES.find((s) => s.id === id)
  return (meta && meta.tone) || 'neutral'
}

const priorityTone = { high: 'neg', medium: 'warn', low: 'neutral' }

const lineText = (item, lang) => {
  if (!item) return ''
  if (typeof item === 'string') return item
  return lang === 'ar' ? item.textAr || item.textEn || '' : item.textEn || item.textAr || ''
}

const blankForm = () => ({
  titleEn: '',
  titleAr: '',
  problemEn: '',
  problemAr: '',
  objectiveEn: '',
  objectiveAr: '',
  measureEn: '',
  measureAr: '',
  targetValue: '',
  reviewDate: '',
  ownerId: '',
  approverId: '',
  branchId: '',
  priority: 'medium',
  factEn: '',
  factAr: '',
  factSource: '',
  optionEn: '',
  optionAr: '',
  assumption: '',
  unknown: '',
  chosenOptionId: '',
})

export default function DecisionIntelligence({ initialTab = 'register' }) {
  const { lang, fmt, pick } = useLocale()
  const dx = makeT(lang)
  const intel = useIntel()
  const { users } = useGovernance()
  const data = useData()

  const [tab, setTab] = useState(initialTab)
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const [selectedId, setSelectedId] = useState('')
  const [note, setNote] = useState('')
  const [flash, setFlash] = useState('')
  const [error, setError] = useState('')
  const [form, setForm] = useState(null)

  const errText = (err) => {
    if (!err) return ''
    const map = {
      write: 'dx.error.write',
      perm: 'dx.error.perm',
      identity: 'dx.error.identity',
      locked: 'dx.error.locked',
      state: 'dx.error.state',
      note: 'dx.error.note',
      missing: 'dx.error.missing',
      own: 'dx.error.own',
      evidence: 'dx.error.evidence',
      notYours: 'dx.error.notYours',
      unknown: 'dx.error.unknown',
    }
    const vars = { ...(err.vars || {}) }
    if (vars.field && dx(`dx.gap.${vars.field}`) !== `dx.gap.${vars.field}`) vars.field = dx(`dx.gap.${vars.field}`)
    return dx(map[err.code] || 'dx.error.write', vars)
  }

  const decisions = intel.decisions
  const nm = (v) => (v ? (lang === 'ar' ? v.ar || v.en : v.en || v.ar) : '')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return decisions.filter((d) => {
      if (status !== 'all' && d.status !== status) return false
      if (!q) return true
      return [d.code, d.titleEn, d.titleAr, d.ownerName?.en, d.ownerName?.ar]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    })
  }, [decisions, status, query])

  const current = decisions.find((d) => d.id === selectedId) || filtered[0] || null
  const summary = intel.summary

  if (!intel.mayView) {
    return (
      <div className="rise">
        <PageIntro title={dx('dx.dec.title')} subtitle={dx('dx.dec.sub')} />
        <NoAccess title={dx('dx.noAccess')} hint={dx('dx.noAccessHint')} />
      </div>
    )
  }

  const run = async (decision, actionId) => {
    setError('')
    const res = await intel.actOnDecision(decision, actionId, note)
    if (res.ok) {
      setNote('')
      setFlash(`${dx(`dx.action.${actionId}`)} · ${dx(`dx.dstatus.${res.status}`)}`)
      setTimeout(() => setFlash(''), 4000)
    } else {
      setError(errText(res.error))
    }
  }

  const submitForm = async () => {
    setError('')
    if (!String(form.titleEn || form.titleAr || '').trim()) {
      setError(dx('dx.dec.needTitle'))
      return
    }
    const facts = String(form.factEn || form.factAr || '').trim()
      ? [{ id: 'f1', textEn: form.factEn, textAr: form.factAr, source: form.factSource }]
      : []
    const options = String(form.optionEn || form.optionAr || '').trim()
      ? [{ id: 'o1', titleEn: form.optionEn, titleAr: form.optionAr, risk: 'medium' }]
      : []
    const res = await intel.createDecision({
      titleEn: form.titleEn,
      titleAr: form.titleAr,
      problemEn: form.problemEn,
      problemAr: form.problemAr,
      objectiveEn: form.objectiveEn,
      objectiveAr: form.objectiveAr,
      measureEn: form.measureEn,
      measureAr: form.measureAr,
      targetValue: form.targetValue === '' ? '' : +form.targetValue,
      reviewDate: form.reviewDate,
      ownerId: form.ownerId,
      approverId: form.approverId,
      branchId: form.branchId,
      priority: form.priority,
      scopeType: form.branchId ? 'location' : 'tenant',
      facts,
      options,
      assumptions: String(form.assumption || '').trim()
        ? [{ id: 'a1', textEn: form.assumption, textAr: '' }]
        : [],
      unknowns: String(form.unknown || '').trim()
        ? [{ id: 'u1', textEn: form.unknown, textAr: '' }]
        : [],
      chosenOptionId: options.length ? 'o1' : '',
    })
    if (res.ok) {
      setForm(null)
      setSelectedId(res.id)
      setTab('register')
      setFlash(dx('dx.dec.created', { code: res.code }))
      setTimeout(() => setFlash(''), 5000)
    } else {
      setError(errText(res.error))
    }
  }

  return (
    <div className="rise">
      <PageIntro title={dx('dx.dec.title')} subtitle={dx('dx.dec.sub')}>
        {intel.mayCreate ? (
          <button type="button" className="btn btn-primary" onClick={() => setForm(blankForm())}>
            <Plus size={14} /> {dx('dx.dec.new')}
          </button>
        ) : (
          <span className="text-[11px] text-[var(--muted)]">{dx('dx.readOnly')}</span>
        )}
      </PageIntro>

      <Notice tone="info" className="mb-3">
        {dx('dx.dec.notice')}
      </Notice>

      {flash ? (
        <div className="mb-3 rounded-lg border border-[var(--pos)] bg-[var(--pos-soft)] px-3 py-2 text-[11.5px] text-[#0a7a54] flex items-center gap-1.5">
          <CheckCircle2 size={13} /> {flash}
        </div>
      ) : null}
      {error && !form ? (
        <div className="mb-3 rounded-lg border border-[var(--neg)] bg-[var(--neg-soft)] px-3 py-2 text-[11.5px] text-[#b91c1c] flex items-center gap-1.5">
          <AlertTriangle size={13} /> {error}
        </div>
      ) : null}

      <Tabs
        className="mb-4"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'register', label: dx('dx.tab.register'), count: summary.total },
          { id: 'rca', label: dx('dx.tab.rca') },
          { id: 'history', label: dx('dx.tab.history') },
        ]}
      />

      {tab === 'register' ? (
        <>
          <Grid cols={5}>
            <Kpi label={dx('dx.dec.kpiTotal')} value={fmt.num(summary.total)} tone="teal" />
            <Kpi label={dx('dx.dec.kpiOpen')} value={fmt.num(summary.open)} />
            <Kpi label={dx('dx.dec.kpiAwaiting')} value={fmt.num(summary.awaiting)} tone={summary.awaiting ? 'warn' : 'neutral'} />
            <Kpi label={dx('dx.dec.kpiImplementing')} value={fmt.num(summary.implementing)} tone="info" />
            <Kpi label={dx('dx.dec.kpiMeasured')} value={fmt.num(summary.measured)} tone="pos" />
          </Grid>

          <div className="grid grid-cols-1 lg:grid-cols-5 gap-3 mt-3">
            <Panel
              className="lg:col-span-3"
              title={dx('dx.tab.register')}
              hint={`${fmt.num(filtered.length)} / ${fmt.num(decisions.length)}`}
              bodyClass="!p-0"
              action={
                <div className="flex items-center gap-1.5">
                  <div className="relative">
                    <Search size={12} className="absolute top-2.5 start-2 text-[var(--muted)]" />
                    <input
                      className="input ps-7 w-[150px]"
                      placeholder={dx('dx.search')}
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      aria-label={dx('dx.search')}
                    />
                  </div>
                  <select className="input" value={status} onChange={(e) => setStatus(e.target.value)} aria-label={dx('dx.status')}>
                    <option value="all">{dx('dx.all')}</option>
                    {DECISION_STATUSES.map((s) => (
                      <option key={s.id} value={s.id}>
                        {dx(`dx.dstatus.${s.id}`)}
                      </option>
                    ))}
                  </select>
                </div>
              }
            >
              {filtered.length === 0 ? (
                <Empty title={dx('dx.dec.empty')} hint={dx('dx.dec.emptyHint')} />
              ) : (
                <div className="tbl-scroll">
                  <table className="tbl">
                    <thead>
                      <tr>
                        <th>{dx('dx.dec.colCode')}</th>
                        <th>{dx('dx.dec.colTitle')}</th>
                        <th>{dx('dx.dec.colScope')}</th>
                        <th>{dx('dx.dec.colOwner')}</th>
                        <th>{dx('dx.dec.colStatus')}</th>
                        <th>{dx('dx.dec.colReview')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.map((d) => (
                        <tr
                          key={d.id}
                          data-clickable="true"
                          onClick={() => setSelectedId(d.id)}
                          className={current && current.id === d.id ? 'bg-[var(--teal-soft)]' : ''}
                        >
                          <td className="num text-[11px] text-[var(--muted)]">{d.code}</td>
                          <td className="font-medium text-[var(--ink)] max-w-[240px]">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="truncate">{pick(d, 'title')}</span>
                              {d.demo ? <Badge tone="neutral">{dx('dx.demoBadge')}</Badge> : null}
                            </div>
                          </td>
                          <td className="text-[var(--muted)] text-[11.5px]">
                            {d.branchId ? nm(d.branchLabel) : dx('dx.tenantWide')}
                          </td>
                          <td className="text-[11.5px]">{nm(d.ownerName) || '—'}</td>
                          <td>
                            <Badge tone={statusTone(d.status)}>{dx(`dx.dstatus.${d.status}`)}</Badge>
                          </td>
                          <td className="num text-[11.5px] text-[var(--muted)]">{d.reviewDate || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>

            <div className="lg:col-span-2">
              <DecisionDetail
                decision={current}
                dx={dx}
                lang={lang}
                fmt={fmt}
                pick={pick}
                note={note}
                setNote={setNote}
                onAction={run}
              />
            </div>
          </div>
        </>
      ) : null}

      {tab === 'rca' ? <RootCause dx={dx} lang={lang} fmt={fmt} data={data} intel={intel} onCreated={(id) => { setSelectedId(id); setTab('register') }} setFlash={setFlash} /> : null}

      {tab === 'history' ? <HistoryTab dx={dx} lang={lang} fmt={fmt} decisions={decisions} pick={pick} /> : null}

      <Modal
        open={!!form}
        onClose={() => setForm(null)}
        title={dx('dx.dec.formTitle')}
        subtitle={dx('dx.dec.notice')}
        width="lg"
        footer={
          <div className="flex items-center justify-between gap-2">
            {error ? <span className="text-[11px] text-[#b91c1c]">{error}</span> : <span />}
            <div className="flex items-center gap-2">
              <button type="button" className="btn" onClick={() => setForm(null)}>
                {dx('dx.cancel')}
              </button>
              <button type="button" className="btn btn-primary" onClick={submitForm} disabled={intel.busy}>
                {intel.busy ? dx('dx.saving') : dx('dx.create')}
              </button>
            </div>
          </div>
        }
      >
        {form ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Field label={`${dx('dx.dec.fTitle')} · EN`}>
              <TextInput value={form.titleEn} onChange={(e) => setForm({ ...form, titleEn: e.target.value })} />
            </Field>
            <Field label={`${dx('dx.dec.fTitle')} · AR`}>
              <TextInput value={form.titleAr} onChange={(e) => setForm({ ...form, titleAr: e.target.value })} dir="rtl" />
            </Field>
            <Field label={`${dx('dx.dec.fProblem')} · EN`} className="md:col-span-2">
              <textarea
                className="input w-full min-h-[62px]"
                value={form.problemEn}
                onChange={(e) => setForm({ ...form, problemEn: e.target.value })}
              />
            </Field>
            <Field label={`${dx('dx.dec.fProblem')} · AR`} className="md:col-span-2">
              <textarea
                className="input w-full min-h-[62px]"
                dir="rtl"
                value={form.problemAr}
                onChange={(e) => setForm({ ...form, problemAr: e.target.value })}
              />
            </Field>
            <Field label={`${dx('dx.dec.fObjective')} · EN`}>
              <TextInput value={form.objectiveEn} onChange={(e) => setForm({ ...form, objectiveEn: e.target.value })} />
            </Field>
            <Field label={`${dx('dx.dec.fObjective')} · AR`}>
              <TextInput dir="rtl" value={form.objectiveAr} onChange={(e) => setForm({ ...form, objectiveAr: e.target.value })} />
            </Field>
            <Field label={`${dx('dx.dec.fFact')} · EN`} hint={dx('dx.dec.factsHint')}>
              <TextInput value={form.factEn} onChange={(e) => setForm({ ...form, factEn: e.target.value })} />
            </Field>
            <Field label={`${dx('dx.dec.fFact')} · AR`}>
              <TextInput dir="rtl" value={form.factAr} onChange={(e) => setForm({ ...form, factAr: e.target.value })} />
            </Field>
            <Field label={dx('dx.dec.fFactSource')}>
              <TextInput value={form.factSource} onChange={(e) => setForm({ ...form, factSource: e.target.value })} />
            </Field>
            <Field label={dx('dx.dec.fPriority')}>
              <Select
                options={DECISION_PRIORITIES.map((p) => ({ value: p, label: dx(`dx.priority.${p}`) }))}
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
              />
            </Field>
            <Field label={`${dx('dx.dec.fOption')} · EN`}>
              <TextInput value={form.optionEn} onChange={(e) => setForm({ ...form, optionEn: e.target.value })} />
            </Field>
            <Field label={`${dx('dx.dec.fOption')} · AR`}>
              <TextInput dir="rtl" value={form.optionAr} onChange={(e) => setForm({ ...form, optionAr: e.target.value })} />
            </Field>
            <Field label={dx('dx.dec.fAssumption')}>
              <TextInput value={form.assumption} onChange={(e) => setForm({ ...form, assumption: e.target.value })} />
            </Field>
            <Field label={dx('dx.dec.fUnknown')}>
              <TextInput value={form.unknown} onChange={(e) => setForm({ ...form, unknown: e.target.value })} />
            </Field>
            <Field label={dx('dx.dec.fOwner')}>
              <Select
                options={[{ value: '', label: '—' }, ...(users || []).map((u) => ({ value: u.id, label: pick(u, 'name') }))]}
                value={form.ownerId}
                onChange={(e) => setForm({ ...form, ownerId: e.target.value })}
              />
            </Field>
            <Field label={dx('dx.dec.fApprover')} hint={dx('dx.dec.approvalWall')}>
              <Select
                options={[{ value: '', label: '—' }, ...(users || []).map((u) => ({ value: u.id, label: pick(u, 'name') }))]}
                value={form.approverId}
                onChange={(e) => setForm({ ...form, approverId: e.target.value })}
              />
            </Field>
            <Field label={dx('dx.dec.fBranch')}>
              <Select
                options={[
                  { value: '', label: dx('dx.tenantWide') },
                  ...(data.branches || []).map((b) => ({ value: b.id, label: pick(b, 'name') })),
                ]}
                value={form.branchId}
                onChange={(e) => setForm({ ...form, branchId: e.target.value })}
              />
            </Field>
            <Field label={dx('dx.dec.fMeasure')}>
              <TextInput value={form.measureEn} onChange={(e) => setForm({ ...form, measureEn: e.target.value })} />
            </Field>
            <Field label={dx('dx.dec.fTarget')}>
              <TextInput
                type="number"
                value={form.targetValue}
                onChange={(e) => setForm({ ...form, targetValue: e.target.value })}
              />
            </Field>
            <Field label={dx('dx.dec.fReview')}>
              <TextInput type="date" value={form.reviewDate} onChange={(e) => setForm({ ...form, reviewDate: e.target.value })} />
            </Field>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}

function DecisionDetail({ decision, dx, lang, fmt, pick, note, setNote, onAction }) {
  if (!decision) {
    return (
      <Panel title={dx('dx.dec.detail')}>
        <Empty title={dx('dx.dec.selectPrompt')} />
      </Panel>
    )
  }
  const nm = (v) => (v ? (lang === 'ar' ? v.ar || v.en : v.en || v.ar) : '')
  const outcome = decisionOutcome(decision)
  return (
    <Panel
      title={dx('dx.dec.detail')}
      hint={decision.code}
      action={<Badge tone={statusTone(decision.status)}>{dx(`dx.dstatus.${decision.status}`)}</Badge>}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[13px] font-semibold text-[var(--navy)] leading-snug">{pick(decision, 'title')}</div>
          <div className="text-[10.5px] text-[var(--muted)] mt-1 flex items-center gap-2 flex-wrap">
            <span>
              {dx('dx.owner')}: {nm(decision.ownerName) || '—'}
            </span>
            <span>·</span>
            <span>{decision.branchId ? nm(decision.branchLabel) : dx('dx.tenantWide')}</span>
          </div>
        </div>
        <Badge tone={priorityTone[decision.priority] || 'neutral'}>{dx(`dx.priority.${decision.priority}`)}</Badge>
      </div>

      <div className="mt-3 space-y-2.5 text-[11.5px] leading-snug">
        <Block label={dx('dx.dec.problem')} text={pick(decision, 'problem')} />
        <Block label={dx('dx.dec.objective')} text={pick(decision, 'objective')} />

        <div>
          <div className="kicker mb-1">{dx('dx.dec.facts')}</div>
          {(decision.facts || []).length === 0 ? (
            <p className="text-[11px] text-[var(--muted)]">—</p>
          ) : (
            <ul className="space-y-1">
              {decision.facts.map((f) => (
                <li key={f.id} className="flex gap-1.5 text-[var(--ink-soft)]">
                  <span className="mt-[5px] w-1 h-1 rounded-full bg-[var(--teal)] shrink-0" />
                  <span>
                    {lineText(f, lang)}
                    {f.source ? <span className="text-[10px] text-[var(--muted)]"> · {f.source}</span> : null}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <ListBlock label={dx('dx.dec.assumptions')} items={decision.assumptions} lang={lang} tone="warn" />
        <ListBlock label={dx('dx.dec.unknowns')} items={decision.unknowns} lang={lang} tone="muted" />

        <div>
          <div className="kicker mb-1">{dx('dx.dec.options')}</div>
          {(decision.options || []).length === 0 ? (
            <p className="text-[11px] text-[var(--muted)]">—</p>
          ) : (
            <ul className="space-y-1">
              {decision.options.map((o) => (
                <li key={o.id} className="flex items-center gap-1.5">
                  <span className={o.id === decision.chosenOptionId ? 'text-[var(--navy)] font-medium' : 'text-[var(--ink-soft)]'}>
                    {pick(o, 'title')}
                  </span>
                  {o.id === decision.chosenOptionId ? <Badge tone="teal">{dx('dx.dec.chosen')}</Badge> : null}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="grid grid-cols-2 gap-x-3 gap-y-2 pt-2 border-t border-[var(--line)]">
          <Stat label={dx('dx.dec.measure')} value={pick(decision, 'measure') || '—'} />
          <Stat label={dx('dx.dec.reviewDate')} value={decision.reviewDate || '—'} />
          <Stat label={dx('dx.dec.target')} value={Number.isFinite(+decision.targetValue) && decision.targetValue !== '' ? fmt.num(decision.targetValue) : '—'} />
          <Stat label={dx('dx.dec.actual')} value={Number.isFinite(+decision.actualValue) ? fmt.num(decision.actualValue) : '—'} />
        </div>

        <div className="pt-2 border-t border-[var(--line)]">
          <div className="kicker mb-1">{dx('dx.dec.outcome')}</div>
          {outcome ? (
            <div className="flex items-center gap-2">
              <Badge tone={outcome.met ? 'pos' : 'neg'}>{dx(outcome.met ? 'dx.dec.met' : 'dx.dec.missed')}</Badge>
              <span className="num text-[11.5px]">
                {fmt.num1(outcome.abs)} {outcome.pct != null ? `(${fmt.num1(outcome.pct)}%)` : ''}
              </span>
            </div>
          ) : (
            <p className="text-[11px] text-[var(--muted)]">{dx('dx.dec.noOutcome')}</p>
          )}
        </div>

        <div className="pt-2 border-t border-[var(--line)]">
          <div className="kicker mb-1">{dx('dx.dec.gaps')}</div>
          {decision.gaps.length === 0 ? (
            <p className="text-[11px] text-[#0a7a54] flex items-center gap-1">
              <CheckCircle2 size={11} /> {dx('dx.dec.gapsClear')}
            </p>
          ) : (
            <p className="text-[11px] text-[var(--warn)]">
              {dx('dx.dec.gapsHint')} {decision.gaps.map((g) => dx(`dx.gap.${g}`)).join(' · ')}
            </p>
          )}
        </div>

        {(decision.actions || []).length ? (
          <div className="pt-2 border-t border-[var(--line)]">
            <div className="kicker mb-1.5">{dx('dx.note')}</div>
            <TextInput value={note} onChange={(e) => setNote(e.target.value)} placeholder={dx('dx.dec.actionNote')} />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {decision.actions.map((tr) => (
                <button key={tr.id} type="button" className="btn h-8 px-2.5 text-[11px]" onClick={() => onAction(decision, tr.id)}>
                  {dx(`dx.action.${tr.id}`)}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <p className="text-[11px] text-[var(--muted)] pt-2 border-t border-[var(--line)]">{dx('dx.dec.noAction')}</p>
        )}

        <div className="pt-2 border-t border-[var(--line)]">
          <div className="kicker mb-1">{dx('dx.dec.history')}</div>
          {(decision.history || []).length === 0 ? (
            <p className="text-[11px] text-[var(--muted)]">{dx('dx.dec.noHistory')}</p>
          ) : (
            <ol className="space-y-1.5">
              {[...(decision.history || [])].reverse().map((h, i) => (
                <li key={`${h.at}-${i}`} className="text-[11px] text-[var(--ink-soft)]">
                  <span className="font-medium text-[var(--navy)]">{dx(`dx.action.${h.action}`) !== `dx.action.${h.action}` ? dx(`dx.action.${h.action}`) : h.action}</span>
                  <span className="text-[var(--muted)]"> · {h.byNameEn || h.by || '—'} · {fmt.dateLabel(h.at)}</span>
                  {h.note ? <div className="text-[10.5px] text-[var(--muted)]">{h.note}</div> : null}
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </Panel>
  )
}

function RootCause({ dx, lang, fmt, data, intel, onCreated, setFlash }) {
  const { branches, metrics, months, month, setMonth, loading } = data
  const [scopeId, setScopeId] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const model = useMemo(() => {
    if (!month) return null
    const rows = branchRollup(branches, metrics, month)
    const prevKey = prevMonth(month)
    const prevRows = months.includes(prevKey) ? branchRollup(branches, metrics, prevKey) : []
    return { rows, prevRows, prevKey, group: summarise(rows), prevGroup: prevRows.length ? summarise(prevRows) : null }
  }, [branches, metrics, month, months])

  if (loading || !model) return <Empty title={dx('dx.noData')} />
  if (!model.prevGroup) return <Empty title={dx('dx.rca.needsPrev')} />

  const current = scopeId ? model.rows.find((r) => r.id === scopeId) : model.group
  const previous = scopeId ? model.prevRows.find((r) => r.id === scopeId) : model.prevGroup
  if (!current || !previous) return <Empty title={dx('dx.noData')} />

  const part = decompose(current, previous)
  const signals = driverSignals(current, previous)
  const scopeLabel = scopeId ? (model.rows.find((r) => r.id === scopeId)?.nameEn || '') : dx('dx.tenantWide')

  const movements = model.rows
    .map((r) => {
      const before = model.prevRows.find((p) => p.id === r.id)
      return before ? { id: r.id, nameEn: r.nameEn, nameAr: r.nameAr, delta: r.profit - before.profit, profit: r.profit } : null
    })
    .filter(Boolean)
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))

  const openDecision = async () => {
    setBusy(true)
    setErr('')
    const res = await intel.createDecision({
      titleEn: `Variance review — ${scopeLabel} ${month}`,
      titleAr: `مراجعة التغيّر — ${scopeLabel} ${month}`,
      problemEn: dx('dx.rca.factStart', {
        amount: fmt.moneyNumber(part.total),
        from: model.prevKey,
        to: month,
        scope: scopeLabel,
      }),
      problemAr: dx('dx.rca.factStart', {
        amount: fmt.moneyNumber(part.total),
        from: model.prevKey,
        to: month,
        scope: scopeLabel,
      }),
      objectiveEn: '',
      objectiveAr: '',
      facts: [
        {
          id: 'f1',
          textEn: `Profit movement decomposed: revenue ${fmt.moneyNumber(part.revenueEffect)}, direct cost ${fmt.moneyNumber(part.directEffect)}, operating cost ${fmt.moneyNumber(part.opexEffect)}.`,
          textAr: `تفكيك حركة الربح: الإيراد ${fmt.moneyNumber(part.revenueEffect)}، التكلفة المباشرة ${fmt.moneyNumber(part.directEffect)}، المصروف التشغيلي ${fmt.moneyNumber(part.opexEffect)}.`,
          source: 'PVM analytics · variance decomposition',
        },
      ],
      assumptions: [{ id: 'a1', textEn: dx('dx.rca.assumptionStart'), textAr: dx('dx.rca.assumptionStart') }],
      unknowns: [{ id: 'u1', textEn: dx('dx.rca.unknownStart'), textAr: dx('dx.rca.unknownStart') }],
      options: [],
      chosenOptionId: '',
      ownerId: '',
      approverId: '',
      branchId: scopeId || '',
      scopeType: scopeId ? 'location' : 'tenant',
      priority: Math.abs(part.total) > 0 ? 'medium' : 'low',
      reviewDate: '',
    })
    setBusy(false)
    if (res.ok) {
      setFlash(dx('dx.dec.created', { code: res.code }))
      setTimeout(() => setFlash(''), 5000)
      onCreated(res.id)
    } else {
      setErr(dx('dx.error.perm', { perm: 'decisions.create' }))
    }
  }

  return (
    <>
      <Panel
        title={dx('dx.rca.decompose')}
        hint={dx('dx.rca.sub')}
        action={
          <div className="flex items-center gap-1.5">
            <select className="input" value={scopeId} onChange={(e) => setScopeId(e.target.value)} aria-label={dx('dx.rca.scope')}>
              <option value="">{dx('dx.tenantWide')}</option>
              {model.rows.map((r) => (
                <option key={r.id} value={r.id}>
                  {lang === 'ar' ? r.nameAr || r.nameEn : r.nameEn}
                </option>
              ))}
            </select>
            <select className="input" value={month} onChange={(e) => setMonth(e.target.value)} aria-label={dx('dx.period')}>
              {months.map((m) => (
                <option key={m} value={m}>
                  {fmt.monthLabel(m)}
                </option>
              ))}
            </select>
          </div>
        }
      >
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          <Decomp label={dx('dx.rca.revenueEffect')} value={part.revenueEffect} fmt={fmt} />
          <Decomp label={dx('dx.rca.directEffect')} value={part.directEffect} fmt={fmt} />
          <Decomp label={dx('dx.rca.opexEffect')} value={part.opexEffect} fmt={fmt} />
          <Decomp label={dx('dx.rca.total')} value={part.total} fmt={fmt} strong />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
          <Badge tone={part.reconciles ? 'pos' : 'neg'}>{part.reconciles ? dx('dx.rca.reconcilesYes') : dx('dx.rca.reconcilesNo')}</Badge>
          <span className="text-[var(--muted)]">
            {dx('dx.rca.reported')}: <span className="num">{fmt.moneyNumber(part.reported)}</span> · {fmt.monthLabel(model.prevKey)} → {fmt.monthLabel(month)}
          </span>
        </div>

        <div className="mt-3 pt-3 border-t border-[var(--line)]">
          <div className="kicker mb-1.5">{dx('dx.rca.signals')}</div>
          {signals.length === 0 ? (
            <p className="text-[11px] text-[var(--muted)]">{dx('dx.rca.noSignals')}</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {signals.map((s) => (
                <span key={s.id} className="badge badge-neutral">
                  <span className="num">
                    {dx(`dx.rca.signal.${s.id}`)} {s.value > 0 ? '+' : ''}
                    {fmt.num1(s.value)}
                    {s.unit === 'pct' ? '%' : ' pp'}
                  </span>
                </span>
              ))}
            </div>
          )}
          <p className="text-[10.5px] text-[var(--muted)] mt-2 leading-relaxed">{dx('dx.rca.signalNote')}</p>
        </div>

        <div className="mt-3 pt-3 border-t border-[var(--line)] flex items-center justify-between gap-2 flex-wrap">
          {err ? <span className="text-[11px] text-[#b91c1c]">{err}</span> : <span />}
          {intel.mayCreate ? (
            <button type="button" className="btn btn-primary" onClick={openDecision} disabled={busy}>
              <GitBranch size={13} /> {dx('dx.rca.openDecision')}
            </button>
          ) : null}
        </div>
      </Panel>

      <Panel className="mt-3" title={dx('dx.rca.tableBranch')} bodyClass="!p-0">
        {movements.length === 0 ? (
          <Empty title={dx('dx.noData')} />
        ) : (
          <div className="tbl-scroll">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{dx('dx.branch')}</th>
                  <th className="text-end">{dx('dx.rca.delta')}</th>
                  <th className="text-end">{dx('dx.scn.profit')}</th>
                </tr>
              </thead>
              <tbody>
                {movements.map((m) => (
                  <tr key={m.id} data-clickable="true" onClick={() => setScopeId(m.id)}>
                    <td>
                      {lang === 'ar' ? m.nameAr || m.nameEn : m.nameEn}
                    </td>
                    <td className={`text-end num ${m.delta < 0 ? 'text-[#b91c1c]' : 'text-[#0a7a54]'}`}>
                      {fmt.moneyNumber(m.delta)}
                    </td>
                    <td className={`text-end num ${m.profit < 0 ? 'text-[#b91c1c]' : ''}`}>{fmt.moneyNumber(m.profit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  )
}

function HistoryTab({ dx, lang, fmt, decisions, pick }) {
  const rows = useMemo(() => {
    const out = []
    for (const d of decisions) {
      for (const h of d.history || []) {
        out.push({ id: `${d.id}-${h.at}-${out.length}`, decision: d, action: h.action, by: h.byNameEn || h.by, at: h.at, note: h.note })
      }
    }
    return out.sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')))
  }, [decisions])

  if (!rows.length) {
    return (
      <Panel title={dx('dx.hist.title')}>
        <Empty title={dx('dx.hist.empty')} />
      </Panel>
    )
  }

  return (
    <Panel title={dx('dx.hist.title')} hint={dx('dx.hist.sub')} bodyClass="!p-0">
      <div className="tbl-scroll">
        <table className="tbl">
          <thead>
            <tr>
              <th>{dx('dx.dec.colCode')}</th>
              <th>{dx('dx.dec.colTitle')}</th>
              <th>{dx('dx.hist.event')}</th>
              <th>{dx('dx.hist.by')}</th>
              <th>{dx('dx.hist.at')}</th>
              <th>{dx('dx.hist.note')}</th>
              <th>{dx('dx.hist.outcome')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const outcome = decisionOutcome(r.decision)
              return (
                <tr key={r.id}>
                  <td className="num text-[11px] text-[var(--muted)]">{r.decision.code}</td>
                  <td className="max-w-[220px] truncate">{pick(r.decision, 'title')}</td>
                  <td>
                    <Badge tone={statusTone(r.decision.status)}>
                      {dx(`dx.action.${r.action}`) !== `dx.action.${r.action}` ? dx(`dx.action.${r.action}`) : r.action}
                    </Badge>
                  </td>
                  <td className="text-[11.5px]">{r.by || '—'}</td>
                  <td className="num text-[11.5px] text-[var(--muted)]">{fmt.dateLabel(r.at)}</td>
                  <td className="text-[11.5px] text-[var(--muted)] max-w-[220px] truncate">{r.note || '—'}</td>
                  <td className="text-[11.5px]">
                    {outcome ? (
                      <span className={outcome.met ? 'text-[#0a7a54]' : 'text-[#b91c1c]'}>
                        {dx(outcome.met ? 'dx.dec.met' : 'dx.dec.missed')} · {fmt.num1(outcome.abs)}
                      </span>
                    ) : (
                      <span className="text-[var(--muted)]">{dx('dx.hist.noTarget')}</span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  )
}

function Decomp({ label, value, fmt, strong }) {
  return (
    <div className="card px-3 py-2.5">
      <div className="kicker">{label}</div>
      <div
        className={`mt-1 num ${strong ? 'text-[16px] font-semibold' : 'text-[13.5px]'} ${
          value < 0 ? 'text-[#b91c1c]' : value > 0 ? 'text-[#0a7a54]' : 'text-[var(--ink)]'
        }`}
      >
        {fmt.moneyNumber(value)}
      </div>
    </div>
  )
}

function Block({ label, text }) {
  if (!text) return null
  return (
    <div>
      <div className="kicker mb-0.5">{label}</div>
      <p className="text-[var(--ink-soft)]">{text}</p>
    </div>
  )
}

function ListBlock({ label, items, lang, tone }) {
  if (!items || !items.length) return null
  return (
    <div>
      <div className="kicker mb-0.5">{label}</div>
      <ul className="space-y-1">
        {items.map((item, i) => (
          <li
            key={item.id || i}
            className={`flex gap-1.5 ${tone === 'warn' ? 'text-[var(--warn)]' : 'text-[var(--muted)]'}`}
          >
            <span className="mt-[5px] w-1 h-1 rounded-full bg-current shrink-0" />
            <span>{lineText(item, lang)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Stat({ label, value }) {
  return (
    <div>
      <div className="text-[10px] text-[var(--muted)]">{label}</div>
      <div className="text-[12px] font-medium text-[var(--ink)]">{value}</div>
    </div>
  )
}

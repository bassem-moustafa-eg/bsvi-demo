import React, { useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, Lightbulb, Search } from 'lucide-react'
import { Badge, Empty, Grid, Kpi, PageIntro, Panel } from '../components/Ui'
import MonthSourceNote from '../components/MonthSourceNote'
import { Field, NoAccess, Notice, Select, TextInput } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { intelCopy } from '../i18n/intelCopy'
import { useIntel } from '../data/IntelProvider'
import { useData } from '../data/DataProvider'
import { branchRollup, prevMonth, summarise } from '../data/analytics'
import { comparable, useMonthSource } from '../data/monthSource'
import { OPPORTUNITY_STATUSES, deriveOpportunities, opportunityStatusMeta, opportunityTotal } from '../data/decision'

const makeT = (lang) => (key, vars) => {
  const raw = intelCopy[lang]?.[key] ?? intelCopy.en[key] ?? key
  if (!vars) return raw
  return String(raw).replace(/\{(\w+)\}/g, (_, k) => (vars[k] != null ? vars[k] : `{${k}}`))
}

const kindTone = { loss: 'neg', margin: 'warn', opex: 'warn', recovery: 'info', par: 'info' }

export default function Opportunities() {
  const { lang, fmt, pick } = useLocale()
  const dx = makeT(lang)
  const intel = useIntel()
  const { branches, metrics, months, month, setMonth, loading } = useData()
  const src = useMonthSource()

  const [kind, setKind] = useState('all')
  const [priority, setPriority] = useState('all')
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [statusDraft, setStatusDraft] = useState('')
  const [noteDraft, setNoteDraft] = useState('')
  const [valueDraft, setValueDraft] = useState('')
  const [flash, setFlash] = useState('')
  const [error, setError] = useState('')

  const model = useMemo(() => {
    if (!month) return null
    const rows = src.rowsFor(month)
    const prevKey = prevMonth(month)
    const prevRows = months.includes(prevKey) ? comparable(rows, src.rowsFor(prevKey)).prevRows : []
    const group = summarise(rows)
    const opps = deriveOpportunities(rows, group, { month, prevRows })
    return { rows, group, opps }
  }, [branches, metrics, month, months, src])

  if (!intel.mayView) {
    return (
      <div className="rise">
        <PageIntro title={dx('dx.opp.title')} subtitle={dx('dx.opp.sub')} />
        <NoAccess title={dx('dx.noAccess')} hint={dx('dx.noAccessHint')} />
      </div>
    )
  }
  if (loading || !model) return <Empty title={dx('dx.noData')} />

  const withState = model.opps.map((op) => {
    const state = intel.stateFor(op.id)
    return { ...op, state, status: (state && state.status) || 'open' }
  })

  const filtered = withState.filter((op) => {
    if (kind !== 'all' && op.kind !== kind) return false
    if (priority !== 'all' && op.priority !== priority) return false
    const q = query.trim().toLowerCase()
    if (!q) return true
    return [op.nameEn, op.nameAr].filter(Boolean).some((v) => String(v).toLowerCase().includes(q))
  })

  const open = withState.filter((op) => op.status === 'open' || op.status === 'reviewing')
  const accepted = withState.filter((op) => op.status === 'accepted' || op.status === 'actioned')
  const measured = withState.filter((op) => op.status === 'measured')
  const measuredTotal = measured.reduce((s, op) => s + (Number.isFinite(+op.state?.measuredValue) ? +op.state.measuredValue : 0), 0)

  const current = filtered.find((op) => op.id === selectedId) || filtered[0] || null

  const apply = async () => {
    if (!current) return
    setError('')
    const res = await intel.setOpportunityState(current, {
      status: statusDraft || current.status,
      note: noteDraft,
      measuredValue: valueDraft === '' ? current.state?.measuredValue : +valueDraft,
    })
    if (res.ok) {
      setFlash(dx('dx.opp.saved'))
      setNoteDraft('')
      setTimeout(() => setFlash(''), 4000)
    } else {
      setError(
        res.error?.code === 'note'
          ? dx('dx.error.note')
          : res.error?.code === 'perm'
            ? dx('dx.error.perm', { perm: 'decisions.create' })
            : dx('dx.error.write'),
      )
    }
  }

  const openDecision = async () => {
    if (!current) return
    setError('')
    const res = await intel.createDecision({
      titleEn: `${dx(`dx.opp.kind.${current.kind}`)} — ${current.nameEn}`,
      titleAr: `${dx(`dx.opp.kind.${current.kind}`)} — ${current.nameAr || current.nameEn}`,
      problemEn: `${dx(`dx.opp.formula.${current.formula}`)} ${
        Number.isFinite(+current.impact) ? `· ${dx('dx.opp.estimate')}: ${fmt.moneyNumber(current.impact)}` : ''
      }`,
      problemAr: `${dx(`dx.opp.formula.${current.formula}`)} ${
        Number.isFinite(+current.impact) ? `· ${dx('dx.opp.estimate')}: ${fmt.moneyNumber(current.impact)}` : ''
      }`,
      objectiveEn: '',
      objectiveAr: '',
      facts: [
        {
          id: 'f1',
          textEn: current.evidence.map((e) => `${e.key}: ${fmt.num1(e.value)}`).join(' · '),
          textAr: current.evidence.map((e) => `${e.key}: ${fmt.num1(e.value)}`).join(' · '),
          source: `PVM demo dataset · ${current.month}`,
        },
      ],
      assumptions: (current.assumptions || []).map((a, i) => ({
        id: `a${i}`,
        textEn: dx(`dx.opp.assumption.${a}`),
        textAr: dx(`dx.opp.assumption.${a}`),
      })),
      unknowns: [],
      options: [],
      chosenOptionId: '',
      ownerId: '',
      approverId: '',
      branchId: current.branchId || '',
      scopeType: 'location',
      priority: current.priority,
      reviewDate: '',
    })
    if (res.ok) {
      setFlash(dx('dx.dec.created', { code: res.code }))
      setTimeout(() => setFlash(''), 5000)
    } else {
      setError(dx('dx.error.perm', { perm: 'decisions.create' }))
    }
  }

  return (
    <div className="rise">
      <PageIntro title={dx('dx.opp.title')} subtitle={dx('dx.opp.sub')}>
        <select className="input" value={month} onChange={(e) => setMonth(e.target.value)} aria-label={dx('dx.period')}>
          {months.map((m) => (
            <option key={m} value={m}>
              {fmt.monthLabel(m)}
            </option>
          ))}
        </select>
      </PageIntro>

      <MonthSourceNote info={src.infoFor(month)} />

      <Notice tone="info" className="mb-3">
        {dx('dx.opp.notice')}
      </Notice>

      {flash ? (
        <div className="mb-3 rounded-lg border border-[var(--pos)] bg-[var(--pos-soft)] px-3 py-2 text-[11.5px] text-[#0a7a54] flex items-center gap-1.5">
          <CheckCircle2 size={13} /> {flash}
        </div>
      ) : null}

      <Grid cols={4}>
        <Kpi label={dx('dx.opp.kpiEstimate')} value={fmt.moneyCompact(opportunityTotal(open))} hint={dx('dx.period')} tone="teal" />
        <Kpi label={dx('dx.opp.kpiCount')} value={fmt.num(open.length)} tone={open.length ? 'warn' : 'pos'} />
        <Kpi label={dx('dx.opp.kpiAccepted')} value={fmt.num(accepted.length)} tone="info" />
        <Kpi label={dx('dx.opp.kpiMeasured')} value={fmt.moneyCompact(measuredTotal)} hint={`${fmt.num(measured.length)} ${dx('dx.opp.kpiMeasured')}`} tone="pos" />
      </Grid>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-3 mt-3">
        <Panel
          className="lg:col-span-3"
          title={dx('dx.tab.register')}
          hint={dx('dx.opp.estimate')}
          bodyClass="!p-0"
          action={
            <div className="flex items-center gap-1.5">
              <div className="relative">
                <Search size={12} className="absolute top-2.5 start-2 text-[var(--muted)]" />
                <input
                  className="input ps-7 w-[130px]"
                  placeholder={dx('dx.search')}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  aria-label={dx('dx.search')}
                />
              </div>
              <select className="input" value={kind} onChange={(e) => setKind(e.target.value)} aria-label={dx('dx.opp.formula')}>
                <option value="all">{dx('dx.all')}</option>
                {['margin', 'opex', 'loss', 'recovery', 'par'].map((k) => (
                  <option key={k} value={k}>
                    {dx(`dx.opp.kind.${k}`)}
                  </option>
                ))}
              </select>
              <select className="input" value={priority} onChange={(e) => setPriority(e.target.value)} aria-label={dx('dx.priority')}>
                <option value="all">{dx('dx.all')}</option>
                {['high', 'medium', 'low'].map((p) => (
                  <option key={p} value={p}>
                    {dx(`dx.priority.${p}`)}
                  </option>
                ))}
              </select>
            </div>
          }
        >
          {filtered.length === 0 ? (
            <Empty title={dx('dx.opp.empty')} hint={dx('dx.opp.emptyHint')} />
          ) : (
            <div className="tbl-scroll">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>{dx('dx.opp.formula')}</th>
                    <th>{dx('dx.branch')}</th>
                    <th className="text-end">{dx('dx.opp.impact')}</th>
                    <th>{dx('dx.status')}</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((op) => (
                    <tr
                      key={op.id}
                      data-clickable="true"
                      onClick={() => {
                        setSelectedId(op.id)
                        setStatusDraft(op.status)
                        setValueDraft(op.state?.measuredValue != null ? String(op.state.measuredValue) : '')
                      }}
                      className={current && current.id === op.id ? 'bg-[var(--teal-soft)]' : ''}
                    >
                      <td>
                        <div className="flex items-center gap-1.5">
                          <Badge tone={kindTone[op.kind] || 'neutral'}>{dx(`dx.opp.kind.${op.kind}`)}</Badge>
                          <span className="text-[10.5px] text-[var(--muted)]">{dx(`dx.priority.${op.priority}`)}</span>
                        </div>
                      </td>
                      <td className="max-w-[170px] truncate">{lang === 'ar' ? op.nameAr || op.nameEn : op.nameEn}</td>
                      <td className="text-end num">
                        {Number.isFinite(+op.impact) ? fmt.moneyCompact(op.impact) : <span className="text-[10.5px] text-[var(--muted)]">—</span>}
                      </td>
                      <td>
                        <Badge tone={opportunityStatusMeta(op.status).tone}>{dx(`dx.opp.status.${op.status}`)}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <div className="lg:col-span-2">
          {!current ? (
            <Panel title={dx('dx.opp.evidence')}>
              <Empty title={dx('dx.opp.empty')} hint={dx('dx.opp.emptyHint')} />
            </Panel>
          ) : (
            <Panel
              title={dx('dx.opp.kind.' + current.kind)}
              hint={lang === 'ar' ? current.nameAr || current.nameEn : current.nameEn}
              action={<Badge tone={opportunityStatusMeta(current.status).tone}>{dx(`dx.opp.status.${current.status}`)}</Badge>}
            >
              <div className="text-[10.5px] text-[var(--muted)]">{fmt.monthLabel(current.month)}</div>

              <div className="mt-3">
                <div className="kicker mb-1">{dx('dx.opp.estimate')}</div>
                <div className="text-[18px] font-semibold num text-[var(--navy)]">
                  {Number.isFinite(+current.impact) ? fmt.money(current.impact) : dx('dx.opp.ratioOnly')}
                </div>
                <div className="text-[11px] text-[var(--muted)] mt-1 leading-relaxed">{dx(`dx.opp.formula.${current.formula}`)}</div>
              </div>

              <div className="mt-3 pt-3 border-t border-[var(--line)]">
                <div className="kicker mb-1">{dx('dx.opp.evidence')}</div>
                <table className="w-full text-[11px]">
                  <tbody>
                    {current.evidence.map((e) => (
                      <tr key={e.key}>
                        <td className="py-0.5 text-[var(--muted)]">{dx(`dx.ev.${e.key}`)}</td>
                        <td className="py-0.5 text-end num font-medium">
                          {e.unit === 'money' ? fmt.moneyNumber(e.value) : e.unit === 'pct' ? fmt.pct(e.value) : fmt.num1(e.value)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-3 pt-3 border-t border-[var(--line)]">
                <div className="kicker mb-1">{dx('dx.opp.assumptions')}</div>
                <ul className="space-y-1">
                  {(current.assumptions || []).map((a) => (
                    <li key={a} className="flex gap-1.5 text-[11px] text-[var(--warn)] leading-snug">
                      <span className="mt-[5px] w-1 h-1 rounded-full bg-current shrink-0" />
                      {dx(`dx.opp.assumption.${a}`)}
                    </li>
                  ))}
                </ul>
              </div>

              {current.state && current.state.status === 'measured' ? (
                <div className="mt-3 pt-3 border-t border-[var(--line)]">
                  <div className="kicker mb-1">{dx('dx.opp.realized')}</div>
                  <div className="num text-[14px] font-semibold text-[#0a7a54]">
                    {fmt.money(current.state.measuredValue)}
                  </div>
                  <div className="text-[10.5px] text-[var(--muted)] mt-0.5">
                    {dx('dx.opp.vsEstimate', { estimate: Number.isFinite(+current.impact) ? fmt.moneyCompact(current.impact) : '—' })}
                  </div>
                </div>
              ) : null}

              {intel.mayCreate ? (
                <div className="mt-3 pt-3 border-t border-[var(--line)]">
                  <div className="kicker mb-1.5">{dx('dx.opp.setStatus')}</div>
                  <div className="grid grid-cols-2 gap-2">
                    <Field label={dx('dx.status')}>
                      <Select
                        options={OPPORTUNITY_STATUSES.map((s) => ({ value: s.id, label: dx(`dx.opp.status.${s.id}`) }))}
                        value={statusDraft || current.status}
                        onChange={(e) => setStatusDraft(e.target.value)}
                      />
                    </Field>
                    <Field label={dx('dx.opp.measured')}>
                      <TextInput
                        type="number"
                        value={valueDraft}
                        onChange={(e) => setValueDraft(e.target.value)}
                        disabled={(statusDraft || current.status) !== 'measured'}
                      />
                    </Field>
                    <Field label={dx('dx.opp.note')} className="col-span-2">
                      <TextInput value={noteDraft} onChange={(e) => setNoteDraft(e.target.value)} />
                    </Field>
                  </div>
                  {error ? (
                    <div className="mt-1.5 text-[11px] text-[#b91c1c] flex items-center gap-1">
                      <AlertTriangle size={11} /> {error}
                    </div>
                  ) : null}
                  <div className="flex flex-wrap items-center gap-1.5 mt-2">
                    <button type="button" className="btn btn-primary h-9 px-3 text-[11.5px]" onClick={apply} disabled={intel.busy}>
                      {dx('dx.opp.apply')}
                    </button>
                    <button type="button" className="btn h-8 px-2.5 text-[11px]" onClick={openDecision} disabled={intel.busy}>
                      <Lightbulb size={12} /> {dx('dx.dec.new')}
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-[var(--muted)] mt-3 pt-3 border-t border-[var(--line)]">{dx('dx.readOnly')}</p>
              )}
            </Panel>
          )}
        </div>
      </div>
      <p className="text-[10.5px] text-[var(--muted)] mt-2">
        {dx('dx.opp.notice')} · {fmt.monthLabel(month)}
      </p>
    </div>
  )
}

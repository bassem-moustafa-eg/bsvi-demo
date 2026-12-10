import React, { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Plus,
  Search,
  UserCheck,
  UserRound,
  Users,
} from 'lucide-react'
import { Badge, Empty, Grid, Kpi, PageIntro, Panel, Segmented } from '../components/Ui'
import { Drawer, Field, Modal, NoAccess, Notice, Select, TextInput } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { workCopy } from '../i18n/workCopy'
import { useLiveShared } from '../lib/useLive'
import { useGovernance } from '../data/GovernanceProvider'
import { useWork } from '../data/WorkProvider'
import { TASK_PRIORITIES, OPEN_STATUSES, daysUntil, statusMeta } from '../data/work'

const makeT = (lang) => (key, vars) => {
  const raw = workCopy[lang]?.[key] ?? workCopy.en[key] ?? key
  if (!vars) return raw
  return String(raw).replace(/\{(\w+)\}/g, (_, k) => (vars[k] != null ? vars[k] : `{${k}}`))
}

const priorityTone = { high: 'neg', medium: 'warn', low: 'neutral' }

const blank = () => ({
  id: '',
  titleEn: '',
  titleAr: '',
  descEn: '',
  descAr: '',
  responsibilityCode: '',
  ownerId: '',
  reviewerId: '',
  deptEn: '',
  branchId: '',
  priority: 'medium',
  startDate: new Date().toISOString().slice(0, 10),
  dueDate: '',
  evidenceEn: '',
  evidenceAr: '',
  measureEn: '',
  measureAr: '',
  escalationEn: '',
  escalationAr: '',
  supportIds: [],
  scopeType: 'tenant',
  scopeId: '',
})

export default function Tasks() {
  const { lang, fmt, pick } = useLocale()
  const { t, fmt: f } = { t: makeT(lang), fmt }
  const w = (k, vars) => t(k, vars)
  const { can, users, roles, me } = useGovernance()
  const work = useWork()
  const respQ = useLiveShared('responsibilities', { order: 'code' })

  const [filter, setFilter] = useState('open')
  const [status, setStatus] = useState('all')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState(null)
  const [form, setForm] = useState(null)
  const [note, setNote] = useState('')
  const [flash, setFlash] = useState('')
  const [assignTo, setAssignTo] = useState('')
  const [delegateTo, setDelegateTo] = useState('')
  const [delegateUntil, setDelegateUntil] = useState('')
  const [delegateReason, setDelegateReason] = useState('')

  const responsibilities = useMemo(() => {
    const map = new Map()
    ;(respQ.data || []).forEach((r) => map.set(r.code, r))
    return map
  }, [respQ.data])

  const tasks = work.tasks

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return tasks.filter((task) => {
      if (filter === 'mine' && task.ownerId !== me?.id) return false
      if (filter === 'review' && !(task.reviewerId === me?.id && task.status === 'submitted')) return false
      if (filter === 'unassigned' && task.ownerId) return false
      if (filter === 'overdue' && !task.overdue) return false
      if (filter === 'closed' && !['closed', 'cancelled', 'verified'].includes(task.status)) return false
      if (filter === 'open' && !OPEN_STATUSES.includes(task.status)) return false
      if (status !== 'all' && task.status !== status) return false
      if (!q) return true
      return [task.code, task.titleEn, task.titleAr, task.ownerNameEn, task.reviewerNameEn, task.responsibilityCode]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    })
  }, [tasks, filter, status, query, me])

  if (!work.mayView) {
    return (
      <div className="rise">
        <PageIntro title={w('wk.tasks.title')} subtitle={w('wk.tasks.sub')} />
        <NoAccess title={w('wk.tasks.noAccess')} hint={w('wk.tasks.noAccessHint')} />
      </div>
    )
  }

  const summary = work.summary
  const current = selected ? tasks.find((x) => x.id === selected.id) || selected : null

  const run = async (task, actionId) => {
    if (actionId === 'cancel' && !window.confirm(w('wk.tasks.confirmCancel'))) return
    const res = await work.applyAction(task, actionId, note)
    if (res.ok) {
      setNote('')
      setFlash(
        actionId === 'cancel'
          ? w('wk.flash.cancelled')
          : w('wk.flash.actioned', { status: w(`wk.status.${res.status}`) }),
      )
    } else {
      setFlash(w(`wk.err.${res.error.code}`) + (res.error.vars?.perm ? ` (${res.error.vars.perm})` : ''))
    }
  }

  const submitForm = async () => {
    if (!form) return
    if (!form.titleEn.trim()) {
      setFlash(w('wk.err.note'))
      return
    }
    if (form.reviewerId && form.reviewerId === form.ownerId) {
      setFlash(w('wk.err.own'))
      return
    }
    const res = await work.saveTask(form)
    if (res.ok) {
      setForm(null)
      setFlash(w('wk.flash.saved'))
    } else {
      setFlash(w(`wk.err.${res.error.code}`))
    }
  }

  const dueLabel = (task) => {
    const d = daysUntil(task.dueDate)
    if (d == null) return '—'
    if (task.overdue) return w('wk.tasks.overdueBy', { days: Math.abs(d) })
    if (d === 0) return w('wk.tasks.dueToday')
    return w('wk.tasks.dueIn', { days: d })
  }

  return (
    <div className="rise">
      <PageIntro title={w('wk.tasks.title')} subtitle={w('wk.tasks.sub')}>
        {work.mayCreate ? (
          <button type="button" className="btn btn-primary !h-8 !text-[11.5px]" onClick={() => setForm(blank())}>
            <Plus size={13} /> {w('wk.tasks.new')}
          </button>
        ) : null}
      </PageIntro>

      <Notice>{w('wk.tasks.notice')}</Notice>
      {flash ? (
        <div className="mt-3">
          <Notice tone="warn">{flash}</Notice>
        </div>
      ) : null}

      <Grid cols={4} className="mt-4">
        <Kpi label={w('wk.status.in_progress')} value={fmt.num(summary.open)} tone="teal" hint={w('wk.tasks.summary', { open: summary.open, total: summary.total, overdue: summary.overdue })} icon={ClipboardCheck} />
        <Kpi label={w('wk.tasks.mine')} value={fmt.num(summary.mine)} tone="info" icon={UserRound} />
        <Kpi label={w('wk.tasks.awaitingMe')} value={fmt.num(summary.awaitingMe)} tone="warn" icon={UserCheck} />
        <Kpi label={w('wk.tasks.overdue')} value={fmt.num(summary.overdue)} tone={summary.overdue ? 'neg' : 'pos'} icon={AlertTriangle} />
      </Grid>

      <div className="flex flex-wrap items-center gap-2 mt-4 mb-3">
        <Segmented
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'open', label: w('wk.status.in_progress'), count: summary.open },
            { value: 'mine', label: w('wk.tasks.mine'), count: summary.mine },
            { value: 'review', label: w('wk.tasks.review'), count: summary.awaitingMe },
            { value: 'unassigned', label: w('wk.tasks.unassigned'), count: summary.unassigned },
            { value: 'overdue', label: w('wk.tasks.overdue'), count: summary.overdue },
            { value: 'closed', label: w('wk.status.closed'), count: summary.verified },
          ]}
        />
        <div className="flex-1" />
        <div className="relative">
          <Search size={13} className="absolute start-2.5 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={w('wk.tasks.search')}
            aria-label={w('wk.tasks.search')}
            className="input ps-8 !h-8 !text-[11.5px] w-[240px] max-w-full"
          />
        </div>
        <Select
          className="!h-8 !text-[11.5px] !w-auto"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          options={[
            { value: 'all', label: w('wk.tasks.allStatuses') },
            ...OPEN_STATUSES.concat(['verified', 'closed', 'cancelled']).map((s) => ({
              value: s,
              label: w(`wk.status.${s}`),
            })),
          ]}
        />
      </div>

      {filtered.length === 0 ? (
        <Panel title={w('wk.tasks.title')}>
          <Empty title={w('wk.tasks.empty')} hint={w('wk.tasks.emptyHint')} />
        </Panel>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {filtered.map((task) => {
            const meta = statusMeta(task.status)
            const resp = responsibilities.get(task.responsibilityCode)
            return (
              <button
                key={task.id}
                type="button"
                onClick={() => {
                  setSelected(task)
                  setNote('')
                  setAssignTo(task.ownerId || '')
                  setDelegateTo('')
                }}
                className="card p-4 text-start flex flex-col hover:border-[var(--line-strong)]"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[10px] font-semibold text-[var(--muted)] num">{task.code}</span>
                  <span className="flex items-center gap-1.5 shrink-0">
                    <Badge tone={priorityTone[task.priority] || 'neutral'}>{w(`wk.priority.${task.priority}`)}</Badge>
                    <Badge tone={meta.tone}>{w(`wk.status.${task.status}`)}</Badge>
                  </span>
                </div>
                <h3 className="text-[12.5px] font-semibold text-[var(--ink)] leading-snug mt-1.5">
                  {pick(task, 'title')}
                </h3>
                <p className="text-[11px] text-[var(--muted)] leading-snug mt-1 flex-1 line-clamp-2">
                  {pick(task, 'desc')}
                </p>

                <div className="mt-3 pt-2.5 border-t border-[var(--line)] space-y-1.5 text-[11px]">
                  <div className="flex items-center justify-between gap-2 text-[var(--muted)]">
                    <span className="flex items-center gap-1.5 min-w-0">
                      <UserRound size={11} className="shrink-0" />
                      <span className="truncate">
                        {task.ownerNameEn ? pick(task, 'ownerName') : w('wk.tasks.unassignedOwner')}
                      </span>
                    </span>
                    <span className="flex items-center gap-1.5 whitespace-nowrap">
                      <Users size={11} />
                      <span className="truncate">{task.reviewerNameEn ? pick(task, 'reviewerName') : '—'}</span>
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-[var(--muted)] min-w-0">
                      <Clock size={11} className="shrink-0" />
                      <span className="truncate">{resp ? pick(resp, 'name') : task.responsibilityCode || '—'}</span>
                    </span>
                    <span
                      className={`flex items-center gap-1.5 whitespace-nowrap ${
                        task.overdue ? 'text-[#b91c1c] font-medium' : 'text-[var(--muted)]'
                      }`}
                    >
                      <CalendarDays size={11} />
                      {task.dueDate ? fmt.dateLabel(task.dueDate) : '—'}
                    </span>
                  </div>
                </div>
              </button>
            )
          })}
        </div>
      )}

      {/* ── detail ─────────────────────────────────────────── */}
      <Drawer
        open={Boolean(current)}
        onClose={() => setSelected(null)}
        title={current ? `${current.code} · ${pick(current, 'title')}` : ''}
        subtitle={current ? w(`wk.status.${current.status}`) : ''}
        wide
      >
        {current ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone={statusMeta(current.status).tone}>{w(`wk.status.${current.status}`)}</Badge>
              <Badge tone={priorityTone[current.priority] || 'neutral'}>{w(`wk.priority.${current.priority}`)}</Badge>
              {current.overdue ? <Badge tone="neg">{w('wk.tasks.overdue')}</Badge> : null}
              {current.demo ? <Badge tone="neutral">DEMO</Badge> : null}
            </div>

            <p className="text-[12px] text-[var(--ink-soft)] leading-relaxed">{pick(current, 'desc')}</p>

            <div className="grid grid-cols-2 gap-3 text-[11.5px]">
              <Meta label={w('wk.f.owner')}>
                {current.ownerNameEn ? pick(current, 'ownerName') : w('wk.tasks.unassignedOwner')}
              </Meta>
              <Meta label={w('wk.f.reviewer')}>
                {current.reviewerNameEn ? pick(current, 'reviewerName') : '—'}
              </Meta>
              <Meta label={w('wk.f.responsibility')}>
                {(() => {
                  const r = responsibilities.get(current.responsibilityCode)
                  return r ? `${r.code} · ${pick(r, 'name')}` : current.responsibilityCode || '—'
                })()}
              </Meta>
              <Meta label={w('wk.f.branch')}>
                {current.branchNameEn ? pick(current, 'branchName') : '—'}
              </Meta>
              <Meta label={w('wk.f.start')}>{current.startDate ? fmt.dateLabel(current.startDate) : '—'}</Meta>
              <Meta label={w('wk.f.due')}>
                <span className={current.overdue ? 'text-[#b91c1c] font-medium' : ''}>
                  {current.dueDate ? fmt.dateLabel(current.dueDate) : '—'}
                  {current.dueDate ? ` · ${dueLabel(current)}` : ''}
                </span>
              </Meta>
              <Meta label={w('wk.f.evidence')}>{pick(current, 'evidence') || '—'}</Meta>
              <Meta label={w('wk.f.measure')}>{pick(current, 'measure') || '—'}</Meta>
            </div>

            {current.escalationEn ? (
              <div className="rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface-2)] px-3 py-2">
                <div className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[var(--muted)]">
                  {w('wk.f.escalation')}
                </div>
                <p className="text-[11.5px] text-[var(--ink-soft)] mt-1">{pick(current, 'escalation')}</p>
              </div>
            ) : null}

            {current.delegateId ? (
              <Notice>
                {w('wk.tasks.delegatedTo')}: {current.delegateNameEn || current.delegateId}
                {current.delegateUntil ? ` · ${fmt.dateLabel(current.delegateUntil)}` : ''} — {current.delegateReason}
              </Notice>
            ) : null}

            {/* actions */}
            {(() => {
              const actions = work.actionsFor(current)
              if (!actions.length) {
                return (
                  <p className="text-[11.5px] text-[var(--muted)]">
                    {work.mayManage || current.ownerId === me?.id ? '' : w('wk.tasks.readOnly')}
                  </p>
                )
              }
              const needsNote = actions.some((a) => a.note === 'required')
              return (
                <div className="rounded-[var(--radius-sm)] border border-[var(--line)] p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[var(--muted)] mb-2">
                    {w('wk.tasks.action')}
                  </div>
                  {needsNote ? (
                    <div className="mb-2">
                      <Field label={w('wk.tasks.note')}>
                        <textarea
                          className="input w-full"
                          rows={2}
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                        />
                      </Field>
                    </div>
                  ) : null}
                  <div className="flex flex-wrap gap-1.5">
                    {actions.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        disabled={work.busy}
                        onClick={() => run(current, a.id)}
                        className={`btn !h-8 !text-[11.5px] ${a.id === 'verify' || a.id === 'close' ? 'btn-primary' : ''}`}
                      >
                        {w(`wk.act.${a.id}`)}
                      </button>
                    ))}
                  </div>
                </div>
              )
            })()}

            {/* reassign / delegate */}
            {work.mayManage ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-[var(--radius-sm)] border border-[var(--line)] p-3">
                  <div className="text-[11px] font-semibold text-[var(--navy)]">{w('wk.tasks.assign')}</div>
                  <p className="text-[10.5px] text-[var(--muted)] mt-0.5 mb-2">{w('wk.tasks.assignHint')}</p>
                  <Select
                    value={assignTo}
                    onChange={(e) => setAssignTo(e.target.value)}
                    options={[
                      { value: '', label: w('wk.tasks.unassignedOwner') },
                      ...users.map((u) => ({ value: u.id, label: pick(u, 'name') })),
                    ]}
                  />
                  <button
                    type="button"
                    className="btn !h-8 !text-[11.5px] w-full mt-2"
                    disabled={work.busy}
                    onClick={async () => {
                      const res = await work.reassign(current, assignTo, note)
                      setFlash(res.ok ? w('wk.flash.assigned') : w(`wk.err.${res.error.code}`))
                    }}
                  >
                    {w('wk.tasks.assign')}
                  </button>
                </div>
                <div className="rounded-[var(--radius-sm)] border border-[var(--line)] p-3">
                  <div className="text-[11px] font-semibold text-[var(--navy)]">{w('wk.tasks.delegate')}</div>
                  <p className="text-[10.5px] text-[var(--muted)] mt-0.5 mb-2">{w('wk.tasks.delegateHint')}</p>
                  <Select
                    value={delegateTo}
                    onChange={(e) => setDelegateTo(e.target.value)}
                    options={[
                      { value: '', label: '—' },
                      ...users.filter((u) => u.id !== current.ownerId).map((u) => ({ value: u.id, label: pick(u, 'name') })),
                    ]}
                  />
                  <div className="mt-2">
                    <TextInput
                      type="date"
                      value={delegateUntil}
                      onChange={(e) => setDelegateUntil(e.target.value)}
                      aria-label={w('wk.tasks.delegateUntil')}
                    />
                  </div>
                  <div className="mt-2">
                    <TextInput
                      value={delegateReason}
                      onChange={(e) => setDelegateReason(e.target.value)}
                      placeholder={w('wk.tasks.delegateReason')}
                    />
                  </div>
                  <button
                    type="button"
                    className="btn !h-8 !text-[11.5px] w-full mt-2"
                    disabled={work.busy || !delegateTo || !delegateReason.trim()}
                    onClick={async () => {
                      const res = await work.delegate(current, {
                        userId: delegateTo,
                        until: delegateUntil,
                        reason: delegateReason,
                      })
                      setFlash(res.ok ? w('wk.flash.delegated') : w(`wk.err.${res.error.code}`))
                      if (res.ok) setDelegateReason('')
                    }}
                  >
                    {w('wk.tasks.delegate')}
                  </button>
                </div>
              </div>
            ) : null}

            {/* history */}
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[var(--muted)] mb-1.5">
                {w('wk.tasks.history')}
              </div>
              {(current.history || []).length === 0 ? (
                <p className="text-[11.5px] text-[var(--muted)]">{w('wk.tasks.noHistory')}</p>
              ) : (
                <ol className="space-y-1.5">
                  {[...(current.history || [])].reverse().map((h, i) => (
                    <li key={`${h.at}-${i}`} className="flex items-start gap-2 text-[11.5px]">
                      <span className="mt-1 w-1.5 h-1.5 rounded-full bg-[var(--teal)] shrink-0" />
                      <span className="min-w-0">
                        <span className="font-medium text-[var(--ink)]">
                          {w(`wk.act.${h.action}`) !== `wk.act.${h.action}` ? w(`wk.act.${h.action}`) : h.action}
                        </span>
                        {h.to ? <span className="text-[var(--muted)]"> → {w(`wk.status.${h.to}`)}</span> : null}
                        <span className="text-[var(--muted)]">
                          {' '}
                          · {pick(h, 'byName') || h.by} · {fmt.dateLabel(h.at)}
                        </span>
                        {h.note ? <span className="block text-[var(--muted)]">{h.note}</span> : null}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        ) : null}
      </Drawer>

      {/* ── create / edit ──────────────────────────────────── */}
      <Modal
        open={Boolean(form)}
        onClose={() => setForm(null)}
        title={form?.id ? w('wk.tasks.edit') : w('wk.tasks.new')}
        width="lg"
        footer={
          <>
            <button type="button" className="btn !h-8 !text-[11.5px]" onClick={() => setForm(null)}>
              {lang === 'ar' ? 'إغلاق' : 'Close'}
            </button>
            <button type="button" className="btn btn-primary !h-8 !text-[11.5px]" disabled={work.busy} onClick={submitForm}>
              {lang === 'ar' ? 'حفظ' : 'Save'}
            </button>
          </>
        }
      >
        {form ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Field label={w('wk.f.title')}>
                <TextInput value={form.titleEn} onChange={(e) => setForm({ ...form, titleEn: e.target.value })} />
              </Field>
              <Field label={w('wk.f.titleAr')}>
                <TextInput value={form.titleAr} onChange={(e) => setForm({ ...form, titleAr: e.target.value })} dir="rtl" />
              </Field>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Field label={`${w('wk.f.desc')} (EN)`}>
                <textarea className="input w-full" rows={2} value={form.descEn} onChange={(e) => setForm({ ...form, descEn: e.target.value })} />
              </Field>
              <Field label={`${w('wk.f.desc')} (AR)`}>
                <textarea className="input w-full" rows={2} dir="rtl" value={form.descAr} onChange={(e) => setForm({ ...form, descAr: e.target.value })} />
              </Field>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Field label={w('wk.f.responsibility')} hint={w('wk.tasks.notice')}>
                <Select
                  value={form.responsibilityCode}
                  onChange={(e) => setForm({ ...form, responsibilityCode: e.target.value })}
                  options={[
                    { value: '', label: '—' },
                    ...(respQ.data || []).map((r) => ({ value: r.code, label: `${r.code} · ${pick(r, 'name')}` })),
                  ]}
                />
              </Field>
              <Field label={w('wk.f.priority')}>
                <Select
                  value={form.priority}
                  onChange={(e) => setForm({ ...form, priority: e.target.value })}
                  options={TASK_PRIORITIES.map((p) => ({ value: p, label: w(`wk.priority.${p}`) }))}
                />
              </Field>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Field label={w('wk.f.owner')}>
                <Select
                  value={form.ownerId}
                  onChange={(e) => setForm({ ...form, ownerId: e.target.value })}
                  options={[{ value: '', label: w('wk.tasks.unassignedOwner') }, ...users.map((u) => ({ value: u.id, label: pick(u, 'name') }))]}
                />
              </Field>
              <Field label={w('wk.f.reviewer')} hint={w('wk.err.own')}>
                <Select
                  value={form.reviewerId}
                  onChange={(e) => setForm({ ...form, reviewerId: e.target.value })}
                  options={[{ value: '', label: '—' }, ...users.map((u) => ({ value: u.id, label: pick(u, 'name') }))]}
                />
              </Field>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Field label={w('wk.f.start')}>
                <TextInput type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
              </Field>
              <Field label={w('wk.f.due')}>
                <TextInput type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
              </Field>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Field label={`${w('wk.f.evidence')} (EN)`}>
                <TextInput value={form.evidenceEn} onChange={(e) => setForm({ ...form, evidenceEn: e.target.value })} />
              </Field>
              <Field label={`${w('wk.f.evidence')} (AR)`}>
                <TextInput value={form.evidenceAr} dir="rtl" onChange={(e) => setForm({ ...form, evidenceAr: e.target.value })} />
              </Field>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Field label={`${w('wk.f.measure')} (EN)`}>
                <TextInput value={form.measureEn} onChange={(e) => setForm({ ...form, measureEn: e.target.value })} />
              </Field>
              <Field label={`${w('wk.f.escalation')} (EN)`}>
                <TextInput value={form.escalationEn} onChange={(e) => setForm({ ...form, escalationEn: e.target.value })} />
              </Field>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}

function Meta({ label, children }) {
  return (
    <div>
      <div className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[var(--muted)]">{label}</div>
      <div className="text-[11.5px] text-[var(--ink)] mt-0.5 break-words">{children}</div>
    </div>
  )
}

import React, { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, Check, Info, Plus, Target, UserRound, X } from 'lucide-react'
import { Badge, Bar, Empty, Grid, Kpi, PageIntro, Panel, Segmented } from '../components/Ui'
import { useLocale } from '../i18n/LocaleProvider'
import { useData } from '../data/DataProvider'
import { useGovernance } from '../data/GovernanceProvider'
import { useMembership } from '../data/MembershipProvider'
import { db } from '../lib/db'
import { backendEnabled, backendUpsert } from '../lib/backend'

const statusTone = { planned: 'neutral', in_progress: 'info', completed: 'pos', at_risk: 'neg' }
const priorityTone = { high: 'neg', medium: 'warn', low: 'neutral' }

/** Where a plan can go next. A finished plan can be reopened, not silently edited. */
const NEXT = { planned: 'in_progress', in_progress: 'completed', at_risk: 'in_progress' }

export default function ActionPlans() {
  const { t, fmt, pick, lang } = useLocale()
  const { plans, branches, loading, refetch } = useData()
  const { me, logEvent, can } = useGovernance()
  const { members } = useMembership()
  const [filter, setFilter] = useState('all')
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState('')
  const [form, setForm] = useState({
    title: '',
    desc: '',
    branchId: '',
    ownerId: '',
    dueDate: '',
    priority: 'medium',
    impact: '',
  })

  const branchById = useMemo(() => new Map(branches.map((b) => [b.id, b])), [branches])
  const staff = useMemo(() => (members || []).filter((m) => !m.external), [members])
  const filtered = filter === 'all' ? plans : plans.filter((p) => p.status === filter)

  const open = plans.filter((p) => p.status !== 'completed')
  const atRisk = plans.filter((p) => p.status === 'at_risk')
  const avgProgress = plans.length ? Math.round(plans.reduce((s, p) => s + (p.progress || 0), 0) / plans.length) : 0
  const totalImpact = open.reduce((s, p) => s + (p.impact || 0), 0)

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const blank = { title: '', desc: '', branchId: '', ownerId: '', dueDate: '', priority: 'medium', impact: '' }
  const openForm = () => {
    setError('')
    setSaved('')
    setForm(blank)
    setCreating(true)
  }
  const closeForm = () => {
    setForm(blank)
    setCreating(false)
  }

  async function createPlan() {
    setError('')
    if (!form.title.trim()) {
      setError(t('plans.f.titleRequired'))
      return
    }
    const owner = staff.find((m) => m.id === form.ownerId)
    if (!owner) {
      setError(t('plans.f.ownerRequired'))
      return
    }
    setBusy('create')
    const id = `ap-${Date.now().toString(36)}`
    const row = {
      id,
      branchId: form.branchId || null,
      titleEn: form.title.trim(),
      titleAr: form.title.trim(),
      descEn: form.desc.trim(),
      descAr: form.desc.trim(),
      status: 'planned',
      priority: form.priority,
      progress: 0,
      dueDate: form.dueDate || null,
      impact: Number(form.impact) || 0,
      ownerId: owner.id,
      ownerEn: owner.nameEn || owner.name || '',
      ownerAr: owner.nameAr || owner.nameEn || owner.name || '',
      source: 'manual',
      createdAt: new Date().toISOString(),
    }
    try {
      if (backendEnabled) await backendUpsert('action_plans', id, row, { branchId: row.branchId })
      await db.insertShared('action_plans', row, id, { visibleTo: 'public', writableBy: 'anyone' })
      await logEvent({
        action: 'plan.created',
        resourceType: 'action_plan',
        resourceId: id,
        detail: `${row.titleEn} · ${row.ownerEn}`,
      })
      refetch?.()
      setCreating(false)
      setSaved(t('plans.f.saved'))
      setForm(blank)
    } catch (e) {
      setError(e?.message || String(e))
    } finally {
      setBusy(null)
    }
  }

  async function movePlan(plan, next) {
    setError('')
    setBusy(plan.id)
    const patch = {
      status: next,
      // Progress follows the state, so the bar and the badge cannot disagree:
      // done is 100, reopened starts again at 0, starting work begins at 10.
      progress: next === 'completed' ? 100 : next === 'in_progress' ? (plan.status === 'completed' ? 0 : plan.progress || 10) : plan.progress || 0,
      movedAt: new Date().toISOString(),
      movedBy: me?.nameEn || me?.name || '',
    }
    try {
      const merged = { ...plan, ...patch }
      if (backendEnabled) await backendUpsert('action_plans', plan.id, merged, { branchId: plan.branchId })
      await db.updateShared('action_plans', plan.id, patch)
      await logEvent({
        action: `plan.${next}`,
        resourceType: 'action_plan',
        resourceId: plan.id,
        detail: `${plan.titleEn || plan.titleAr} → ${next}`,
      })
      refetch?.()
    } catch (e) {
      setError(e?.message || String(e))
    } finally {
      setBusy(null)
    }
  }

  if (loading && !plans.length) return <Empty title={t('common.loading')} />

  return (
    <div className="rise">
      <PageIntro title={t('nav.actionPlans')} subtitle={t('page.actionPlans.sub')}>
        {can('performance.view') && (
          <button type="button" className="btn btn-primary" onClick={() => (creating ? closeForm() : openForm())}>
            <Plus size={13} className="me-1" />
            {t('plans.new')}
          </button>
        )}
      </PageIntro>

      <div className="flex items-start gap-2 rounded-md border border-[var(--line)] bg-[var(--surface-2)] px-3 py-2 mb-4">
        <Info size={13} className="text-[var(--muted)] mt-0.5 shrink-0" />
        <p className="text-[11px] text-[var(--muted)] leading-snug">{t('plans.note')}</p>
      </div>

      {saved && !creating && (
        <p className="mb-3 rounded-md border border-[var(--line)] bg-[var(--pos-soft,#e9f6ef)] px-3 py-2 text-[11.5px] text-[#0a7a54]">{saved}</p>
      )}
      {error && <p className="mb-3 rounded-md border border-[var(--line)] px-3 py-2 text-[11.5px] text-[var(--neg)]">{error}</p>}

      {creating && (
        <Panel className="mb-4" title={t('plans.new')} hint={t('plans.newHint')}>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-[11px] text-[var(--muted)]">{t('plans.f.title')}</span>
              <input className="input w-full" value={form.title} onChange={set('title')} placeholder={t('plans.f.titlePlaceholder')} />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] text-[var(--muted)]">{t('plans.f.desc')}</span>
              <input className="input w-full" value={form.desc} onChange={set('desc')} />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] text-[var(--muted)]">{t('plans.f.branch')}</span>
              <select className="input w-full" value={form.branchId} onChange={set('branchId')}>
                <option value="">{t('plans.f.noBranch')}</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {pick(b, 'name')}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] text-[var(--muted)]">{t('plans.f.owner')}</span>
              <select className="input w-full" value={form.ownerId} onChange={set('ownerId')}>
                <option value="">{t('plans.f.pickOwner')}</option>
                {staff.map((m) => (
                  <option key={m.id} value={m.id}>
                    {pick(m, 'name')}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] text-[var(--muted)]">{t('plans.f.due')}</span>
              <input className="input w-full" type="date" value={form.dueDate} onChange={set('dueDate')} dir="ltr" />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] text-[var(--muted)]">{t('plans.f.impact')}</span>
              <input className="input w-full" type="number" value={form.impact} onChange={set('impact')} dir="ltr" />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] text-[var(--muted)]">{t('plans.f.priority')}</span>
              <select className="input w-full" value={form.priority} onChange={set('priority')}>
                <option value="high">{t('plans.priority.high')}</option>
                <option value="medium">{t('plans.priority.medium')}</option>
                <option value="low">{t('plans.priority.low')}</option>
              </select>
            </label>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <button type="button" className="btn btn-primary" onClick={createPlan} disabled={busy === 'create'}>
              <Check size={13} className="me-1" />
              {t('plans.f.save')}
            </button>
            <button type="button" className="btn btn-secondary" onClick={closeForm}>
              <X size={13} className="me-1" />
              {t('plans.f.cancel')}
            </button>
          </div>
        </Panel>
      )}

      <Grid cols={4}>
        <Kpi label={t('plans.kpiOpen')} value={fmt.num(open.length)} tone="info" hint={t('plans.summary', { open: open.length, total: plans.length })} />
        <Kpi label={t('plans.status.at_risk')} value={fmt.num(atRisk.length)} tone={atRisk.length ? 'neg' : 'pos'} />
        <Kpi label={t('common.progress')} value={fmt.pct(avgProgress, 0)} tone="teal" />
        <Kpi label={t('common.impact')} value={fmt.moneyCompact(totalImpact)} tone="pos" hint={t('plans.kpiOpen')} />
      </Grid>

      <div className="flex flex-wrap items-center justify-between gap-2 mt-4 mb-2">
        <h2 className="text-[13px] font-semibold text-[var(--navy)]">
          {t('common.showing')} <span className="num">{fmt.num(filtered.length)}</span>
        </h2>
        <Segmented
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: t('common.all'), count: plans.length },
            { value: 'in_progress', label: t('plans.status.in_progress') },
            { value: 'at_risk', label: t('plans.status.at_risk') },
            { value: 'planned', label: t('plans.status.planned') },
            { value: 'completed', label: t('plans.status.completed') },
          ]}
        />
      </div>

      {filtered.length === 0 ? (
        <Panel title={t('nav.actionPlans')}>
          <Empty title={t('plans.empty')} />
        </Panel>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {filtered.map((plan) => {
            const branch = branchById.get(plan.branchId)
            const next = NEXT[plan.status]
            return (
              <div key={plan.id} className="card p-4 flex flex-col">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-[12.5px] font-semibold text-[var(--ink)] leading-snug">{pick(plan, 'title')}</h3>
                  <Badge tone={statusTone[plan.status] || 'neutral'}>{t(`plans.status.${plan.status}`)}</Badge>
                </div>
                <p className="text-[11px] text-[var(--muted)] leading-snug mt-1 flex-1">{pick(plan, 'desc')}</p>

                <div className="flex items-center gap-2 mt-2.5">
                  <Bar value={plan.progress} tone={plan.status === 'at_risk' ? 'neg' : plan.status === 'completed' ? 'pos' : 'teal'} className="flex-1" />
                  <span className="text-[10.5px] text-[var(--muted)] num">{fmt.num(plan.progress)}%</span>
                </div>

                <div className="mt-3 pt-2.5 border-t border-[var(--line)] space-y-1.5 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-[var(--muted)] min-w-0">
                      <Target size={11} className="shrink-0" />
                      <span className="truncate">
                        {branch ? pick(branch, 'name') : t('plans.f.allBranches')}
                        {branch ? ` · ${pick(branch, 'gov')}` : ''}
                      </span>
                    </span>
                    <Badge tone={priorityTone[plan.priority] || 'neutral'}>{t(`plans.priority.${plan.priority}`)}</Badge>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[var(--muted)]">
                    <span className="flex items-center gap-1.5 min-w-0">
                      <UserRound size={11} className="shrink-0" />
                      <span className="truncate">{pick(plan, 'owner')}</span>
                    </span>
                    <span className="flex items-center gap-1.5 whitespace-nowrap">
                      <CalendarDays size={11} />
                      {plan.dueDate ? fmt.dateLabel(plan.dueDate) : '—'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--muted)]">{t('common.impact')}</span>
                    <span className="font-medium text-[#0a7a54] num">{fmt.moneyCompact(plan.impact)}</span>
                  </div>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  {next && (
                    <button
                      type="button"
                      className="btn btn-secondary text-[11px]"
                      onClick={() => movePlan(plan, next)}
                      disabled={busy === plan.id}
                    >
                      {t(`plans.move.${next}`)}
                    </button>
                  )}
                  {plan.status === 'completed' && (
                    <button
                      type="button"
                      className="btn btn-secondary text-[11px]"
                      onClick={() => movePlan(plan, 'in_progress')}
                      disabled={busy === plan.id}
                    >
                      {t('plans.move.reopen')}
                    </button>
                  )}
                  {branch && (
                    <Link
                      to={`/branch-health?branch=${branch.id}`}
                      className="text-[11px] font-medium text-[var(--navy)] hover:text-[#0d7d72]"
                    >
                      {t('ew.openBranch')}
                    </Link>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

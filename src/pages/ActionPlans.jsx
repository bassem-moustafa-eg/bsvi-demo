import React, { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, Info, Target, UserRound } from 'lucide-react'
import { Badge, Bar, Empty, Grid, Kpi, PageIntro, Panel, Segmented } from '../components/Ui'
import { useLocale } from '../i18n/LocaleProvider'
import { useData } from '../data/DataProvider'

const statusTone = { planned: 'neutral', in_progress: 'info', completed: 'pos', at_risk: 'neg' }
const priorityTone = { high: 'neg', medium: 'warn', low: 'neutral' }

export default function ActionPlans() {
  const { t, fmt, pick } = useLocale()
  const { plans, branches, loading } = useData()
  const [filter, setFilter] = useState('all')

  const branchById = useMemo(() => new Map(branches.map((b) => [b.id, b])), [branches])
  const filtered = filter === 'all' ? plans : plans.filter((p) => p.status === filter)

  const open = plans.filter((p) => p.status !== 'completed')
  const atRisk = plans.filter((p) => p.status === 'at_risk')
  const avgProgress = plans.length ? Math.round(plans.reduce((s, p) => s + (p.progress || 0), 0) / plans.length) : 0
  const totalImpact = open.reduce((s, p) => s + (p.impact || 0), 0)

  if (loading && !plans.length) return <Empty title={t('common.loading')} />

  return (
    <div className="rise">
      <PageIntro title={t('nav.actionPlans')} subtitle={t('page.actionPlans.sub')} />

      <div className="flex items-start gap-2 rounded-md border border-[var(--line)] bg-[var(--surface-2)] px-3 py-2 mb-4">
        <Info size={13} className="text-[var(--muted)] mt-0.5 shrink-0" />
        <p className="text-[11px] text-[var(--muted)] leading-snug">{t('plans.note')}</p>
      </div>

      <Grid cols={4}>
        <Kpi label={t('plans.status.in_progress')} value={fmt.num(open.length)} tone="info" hint={t('plans.summary', { open: open.length, total: plans.length })} />
        <Kpi label={t('plans.status.at_risk')} value={fmt.num(atRisk.length)} tone={atRisk.length ? 'neg' : 'pos'} />
        <Kpi label={t('common.progress')} value={fmt.pct(avgProgress, 0)} tone="teal" />
        <Kpi label={t('common.impact')} value={fmt.moneyCompact(totalImpact)} tone="pos" hint={t('plans.status.in_progress')} />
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
                        {branch ? pick(branch, 'name') : '—'}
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
                      {fmt.dateLabel(plan.dueDate)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--muted)]">{t('common.impact')}</span>
                    <span className="font-medium text-[#0a7a54] num">{fmt.moneyCompact(plan.impact)}</span>
                  </div>
                </div>

                {branch && (
                  <Link
                    to={`/branch-health?branch=${branch.id}`}
                    className="mt-2.5 text-[11px] font-medium text-[var(--navy)] hover:text-[#0d7d72]"
                  >
                    {t('ew.openBranch')}
                  </Link>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

import React, { useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  Info,
  Wallet,
  Receipt,
  Siren,
  LineChart as LineChartIcon,
} from 'lucide-react'
import Chart from '../components/Chart'
import BsviSpine from '../components/BsviSpine'
import { Badge, Bar, Card, Empty, Grid, Kpi, MonthSelect, PageIntro, Panel } from '../components/Ui'
import { useLocale } from '../i18n/LocaleProvider'
import { useData } from '../data/DataProvider'
import { useGovernance } from '../data/GovernanceProvider'
import { useMembership } from '../data/MembershipProvider'
import { useFinance } from '../data/FinanceProvider'
import { alertThresholds } from '../data/platform'
import {
  alertCopy,
  branchRollup,
  delta,
  deriveAlerts,
  govRollup,
  prevMonth,
  summarise,
  trendByMonth,
} from '../data/analytics'
import { LIVE_MODULES } from '../data/nav'
const sevTone = { critical: 'neg', warning: 'warn', info: 'info' }
const inviteAwaiting = (inv) => Boolean(inv) && inv.status === 'awaiting-approval'

export default function MyWorld() {
  const { t, fmt, pick } = useLocale()
  const { branches, metrics, plans, months, month, setMonth } = useData()
  const { settings, visibleBranchIds, me } = useGovernance()
  const { invitations } = useMembership()
  const { can, visibleEntries } = useFinance()

  const allowed = useMemo(() => new Set(visibleBranchIds || []), [visibleBranchIds])

  const model = useMemo(() => {
    if (!month) return null
    const scoped = (list) => list.filter((r) => allowed.has(r.id))
    const rows = scoped(branchRollup(branches, metrics, month))
    const prevKey = prevMonth(month)
    const prevRows = months.includes(prevKey) ? scoped(branchRollup(branches, metrics, prevKey)) : []
    const group = summarise(rows)
    const prevGroup = summarise(prevRows)
    const alerts = deriveAlerts(rows, metrics, month, alertThresholds(settings))
    const govs = govRollup(rows)
    const trend = trendByMonth(metrics.filter((m) => allowed.has(m.branchId)), month)
    return { rows, group, prevGroup, alerts, govs, trend }
  }, [branches, metrics, month, months, settings, allowed])

  if (!month || !model) {
    return <Empty title={t('common.loading')} />
  }

  const { rows, group, prevGroup, alerts, govs, trend } = model
  const openPlans = plans.filter((p) => p.status !== 'completed')

  // "Top 5 things you should know" — every item is derived from the reported
  // dataset or the governance record, weighted by consequence, and each one
  // states its evidence. Fewer than five real signals means fewer items.
  const top5 = (() => {
    const items = []
    const critical = alerts.filter((a) => a.severity === 'critical')
    if (critical.length) {
      items.push({
        id: 'critical',
        severity: 'critical',
        weight: 100 + critical.length,
        key: 'top.item.critical',
        vars: { n: critical.length },
        why: 'top.why.critical',
        source: 'early-warning',
        link: '/early-warning',
      })
    }
    const losses = rows.filter((r) => r.profit < 0)
    if (losses.length) {
      items.push({
        id: 'loss',
        severity: 'critical',
        weight: 90 + losses.length,
        key: 'top.item.loss',
        vars: { n: losses.length, total: rows.length },
        why: 'top.why.loss',
        source: 'branch_metrics · net profit',
        link: '/profit',
      })
    }
    const overdue = openPlans.filter((p) => p.dueDate && new Date(p.dueDate) < new Date() && Number(p.progress || 0) < 100)
    if (overdue.length) {
      items.push({
        id: 'overdue',
        severity: 'warning',
        weight: 70 + overdue.length,
        key: 'top.item.overdue',
        vars: { n: overdue.length },
        why: 'top.why.overdue',
        source: 'action_plans · dueDate vs progress',
        link: '/action-plans',
      })
    }
    const move = prevGroup.revenue > 0 ? delta(group.profit, prevGroup.profit) : null
    if (move && move.pct != null && Math.abs(move.pct) >= 5) {
      items.push({
        id: 'move',
        severity: move.abs < 0 ? 'warning' : 'info',
        weight: 60 + Math.min(20, Math.abs(move.pct)),
        key: 'top.item.move',
        vars: { pct: fmt.num1(Math.abs(move.pct)), dir: move.abs < 0 ? 'down' : 'up' },
        why: 'top.why.move',
        source: 'branch_metrics · two periods',
        link: '/executive',
      })
    }
    const missing = rows.filter((r) => !(r.revenue > 0))
    if (missing.length) {
      items.push({
        id: 'data',
        severity: 'warning',
        weight: 50 + missing.length,
        key: 'top.item.data',
        vars: { n: missing.length, total: rows.length },
        why: 'top.why.data',
        source: 'branch_metrics · coverage',
        link: '/performance',
      })
    }
    // Financial workflow: records waiting on the person who can review them, and
    // the person's own records sent back for correction. Both are read from the
    // records themselves — nothing here is a reminder the app invented.
    const awaitingReview = visibleEntries.filter(
      (e) => (e.status === 'submitted' || e.status === 'under_review') && e.createdBy !== me?.id,
    )
    if (can('financial.review') && awaitingReview.length) {
      items.push({
        id: 'finReview',
        severity: 'warning',
        weight: 85 + awaitingReview.length,
        key: 'top.item.finReview',
        vars: { n: awaitingReview.length },
        why: 'top.why.finReview',
        source: 'financial_entries · submitted',
        link: '/finance/review',
      })
    }
    const awaitingApproval = visibleEntries.filter(
      (e) => e.status === 'pending_approval' && e.createdBy !== me?.id,
    )
    if (can('financial.approve') && awaitingApproval.length) {
      items.push({
        id: 'finApprove',
        severity: 'warning',
        weight: 84 + awaitingApproval.length,
        key: 'top.item.finApprove',
        vars: { n: awaitingApproval.length },
        why: 'top.why.finApprove',
        source: 'financial_entries · pending approval',
        link: '/finance/approvals',
      })
    }
    const returned = visibleEntries.filter((e) => e.status === 'returned' && e.createdBy === me?.id)
    if (returned.length) {
      items.push({
        id: 'finReturned',
        severity: 'info',
        weight: 62 + returned.length,
        key: 'top.item.finReturned',
        vars: { n: returned.length },
        why: 'top.why.finReturned',
        source: 'financial_entries · returned',
        link: '/finance/submissions',
      })
    }
    const awaiting = invitations.filter((i) => inviteAwaiting(i))
    if (awaiting.length) {
      items.push({
        id: 'approval',
        severity: 'info',
        weight: 40 + awaiting.length,
        key: 'top.item.approval',
        vars: { n: awaiting.length },
        why: 'top.why.approval',
        source: 'membership_invitations',
        link: '/admin/invitations',
      })
    }
    return items.sort((a, b) => b.weight - a.weight).slice(0, 5)
  })()

  const kpis = [
    {
      label: t('common.revenue'),
      value: fmt.moneyCompact(group.revenue),
      delta: prevGroup.revenue ? delta(group.revenue, prevGroup.revenue) : null,
      tone: 'neutral',
      icon: LineChartIcon,
    },
    {
      label: t('common.profit'),
      value: fmt.moneyCompact(group.profit),
      delta: prevGroup.profit ? delta(group.profit, prevGroup.profit) : null,
      tone: group.profit >= 0 ? 'pos' : 'neg',
      icon: Wallet,
    },
    {
      label: t('common.margin'),
      value: fmt.pct(group.margin),
      delta: prevGroup.revenue ? delta(group.margin, prevGroup.margin) : null,
      tone: group.margin >= 15 ? 'pos' : group.margin >= 8 ? 'warn' : 'neg',
      icon: Receipt,
    },
    {
      label: t('common.portfolio'),
      value: fmt.moneyCompact(group.portfolio),
      delta: prevGroup.portfolio ? delta(group.portfolio, prevGroup.portfolio) : null,
      tone: 'neutral',
      icon: Wallet,
    },
  ]

  return (
    <div className="rise">
      <PageIntro title={t('nav.myWorld')} subtitle={t('page.myWorld.sub')}>
        <MonthSelect months={months} value={month} onChange={setMonth} />
      </PageIntro>

      <div className="mb-3">
        <BsviSpine />
      </div>

      <div className="flex items-start gap-2 rounded-md border border-[var(--line)] bg-[var(--teal-soft)] px-3 py-2 mb-4">
        <Info size={13} className="text-[#0d7d72] mt-0.5 shrink-0" />
        <p className="text-[11px] text-[#0d6b62] leading-snug">
          <span className="font-semibold">{t('org.name')}</span> · {t('org.fictional')} · {t('org.dataSource')}
        </p>
      </div>

      <Panel
        className="mb-3"
        title={t('top.title')}
        hint={t('top.hint', { period: fmt.monthLabel(month), scope: me ? pick(me, 'name') : '—' })}
        action={<Badge tone={top5.length ? 'warn' : 'pos'}>{fmt.num(top5.length)} / 5</Badge>}
        bodyClass="!p-0"
      >
        {top5.length === 0 ? (
          <Empty title={t('top.none')} hint={t('top.noneHint')} />
        ) : (
          top5.map((item, idx) => (
            <div key={item.id} className="px-4 py-3 border-b border-[#eef2f6] last:border-0 flex items-start gap-2.5">
              <span
                className={`mt-0.5 w-5 h-5 shrink-0 rounded-full flex items-center justify-center text-[10px] font-semibold ${
                  item.severity === 'critical'
                    ? 'bg-[var(--neg-soft)] text-[var(--neg)]'
                    : item.severity === 'warning'
                      ? 'bg-[var(--warn-soft)] text-[var(--warn)]'
                      : 'bg-[var(--info-soft)] text-[var(--info)]'
                }`}
              >
                {idx + 1}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[12px] font-semibold text-[var(--ink)]">{t(item.key, item.vars)}</span>
                  <Badge tone={sevTone[item.severity]}>{t(`sev.${item.severity}`)}</Badge>
                </div>
                <p className="text-[11.5px] text-[var(--muted)] mt-0.5 leading-snug">{t(item.why)}</p>
                <p className="text-[10px] text-[var(--muted)] mt-1">
                  {t('top.evidence')} <span className="text-[var(--ink-soft)]" dir="ltr">{item.source}</span>
                </p>
              </div>
              <Link to={item.link} className="shrink-0 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--navy)] hover:text-[#0d7d72] mt-0.5">
                {t('top.open')}
                <ArrowRight size={11} className="rtl-flip" />
              </Link>
            </div>
          ))
        )}
      </Panel>

      <Grid cols={4}>
        {kpis.map((k) => (
          <Kpi key={k.label} {...k} />
        ))}
      </Grid>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 mt-3">
        <Panel
          className="lg:col-span-2"
          title={t('myWorld.attention')}
          hint={t('myWorld.topAlerts')}
          action={<Badge tone={alerts.length ? 'warn' : 'pos'}>{t('ew.count', { count: alerts.length })}</Badge>}
          bodyClass="!p-0"
        >
          {alerts.length === 0 ? (
            <Empty title={t('myWorld.noAlerts')} />
          ) : (
            <div>
              {alerts.slice(0, 4).map((alert) => {
                const copy = alertCopy(alert, t, fmt, pick)
                return (
                  <div
                    key={alert.id}
                    className="px-4 py-3 border-b border-[#eef2f6] last:border-0 flex items-start gap-2.5"
                  >
                    <AlertTriangle
                      size={15}
                      className={`mt-0.5 shrink-0 ${
                        alert.severity === 'critical'
                          ? 'text-[var(--neg)]'
                          : alert.severity === 'warning'
                            ? 'text-[var(--warn)]'
                            : 'text-[var(--info)]'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[12px] font-semibold text-[var(--ink)]">{copy.title}</span>
                        <Badge tone={sevTone[alert.severity]}>{t(`common.${alert.severity === 'critical' ? 'critical' : alert.severity === 'warning' ? 'warning' : 'info'}`)}</Badge>
                      </div>
                      <p className="text-[11.5px] text-[var(--muted)] mt-0.5 leading-snug">{copy.body}</p>
                      <Link
                        to={`/branch-health?branch=${alert.branchId}`}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--navy)] mt-1 hover:text-[#0d7d72]"
                      >
                        {t('ew.openBranch')}
                        <ArrowRight size={11} className="rtl-flip" />
                      </Link>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </Panel>

        <Panel
          title={t('myWorld.plans')}
          hint={t('plans.summary', { open: openPlans.length, total: plans.length })}
          action={
            <Link to="/action-plans" className="text-[11px] font-medium text-[var(--navy)] hover:text-[#0d7d72] whitespace-nowrap">
              {t('common.viewAll')}
            </Link>
          }
          bodyClass="!p-0"
        >
          {openPlans.length === 0 ? (
            <Empty title={t('plans.empty')} />
          ) : (
            openPlans.slice(0, 4).map((plan) => (
              <div key={plan.id} className="px-4 py-2.5 border-b border-[#eef2f6] last:border-0">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[11.5px] font-medium text-[var(--ink)] leading-snug">{pick(plan, 'title')}</span>
                  <Badge tone={plan.status === 'at_risk' ? 'neg' : plan.status === 'in_progress' ? 'info' : 'neutral'}>
                    {t(`plans.status.${plan.status}`)}
                  </Badge>
                </div>
                <div className="flex items-center gap-2 mt-1.5">
                  <Bar value={plan.progress} tone={plan.status === 'at_risk' ? 'neg' : 'teal'} className="flex-1" />
                  <span className="text-[10px] text-[var(--muted)] num">{fmt.num(plan.progress)}%</span>
                </div>
              </div>
            ))
          )}
        </Panel>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 mt-3">
        <Panel className="lg:col-span-2" title={t('myWorld.pulse')} hint={t('myWorld.pulseSub', { period: fmt.monthLabel(month) })}>
          <Chart
            spec={{
              kind: 'line',
              labels: trend.map((p) => fmt.monthShort(p.month)),
              series: [
                { name: t('common.revenue'), data: trend.map((p) => Math.round(p.revenue)) },
                { name: t('common.profit'), data: trend.map((p) => Math.round(p.profit)) },
              ],
            }}
          />
        </Panel>

        <Panel title={t('myWorld.govTable')} bodyClass="!p-0">
          <div className="tbl-scroll">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{t('common.governorate')}</th>
                  <th className="text-end">{t('common.profit')}</th>
                  <th className="text-end">{t('common.margin')}</th>
                </tr>
              </thead>
              <tbody>
                {govs.map((g) => (
                  <tr key={g.key}>
                    <td className="font-medium text-[var(--ink)]">{pick(g, 'gov')}</td>
                    <td className="text-end num">{fmt.moneyCompact(g.profit)}</td>
                    <td className={`text-end num font-medium ${g.margin >= 15 ? 'text-[#0a7a54]' : g.margin >= 8 ? '' : 'text-[#b91c1c]'}`}>
                      {fmt.pct(g.margin)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      <Card className="mt-3 p-4">
        <div className="flex items-center justify-between gap-3 mb-3">
          <h2 className="text-[14px] font-semibold text-[var(--navy)]">{t('myWorld.quick')}</h2>
          <span className="text-[10.5px] text-[var(--muted)] num">
            {fmt.num(rows.length)} {t('common.branchCount')}
          </span>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2">
          {LIVE_MODULES.filter((m) => m.id !== 'myWorld').map((mod) => {
            const Icon = mod.icon
            return (
              <Link
                key={mod.id}
                to={mod.path}
                className="group rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2.5 hover:border-[var(--teal)] hover:bg-[var(--teal-soft)] transition-colors"
              >
                <Icon size={15} className="text-[var(--navy)] mb-2" />
                <div className="text-[11.5px] font-medium text-[var(--navy)] leading-tight">{t(`nav.${mod.id}`)}</div>
                <div className="text-[10px] text-[var(--muted)] mt-1 line-clamp-2 leading-snug">
                  {t(`page.${mod.id}.sub`)}
                </div>
              </Link>
            )
          })}
        </div>
      </Card>

      <div className="flex items-center gap-2 mt-3 text-[10.5px] text-[var(--muted)]">
        <Siren size={11} />
        {t('org.dataSource')}
      </div>
    </div>
  )
}

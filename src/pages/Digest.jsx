import React, { useMemo, useRef, useState } from 'react'
import { Badge, Empty, Grid, Kpi, PageIntro, Panel } from '../components/Ui'
import { useLocale } from '../i18n/LocaleProvider'
import { useData } from '../data/DataProvider'
import { useSector, useTerm } from '../data/SectorProvider'
import { prevMonth, summarise } from '../data/analytics'
import { sectorAlerts } from '../data/sectorAnalytics'
import { useMonthSource } from '../data/monthSource'
import MonthSourceNote from '../components/MonthSourceNote'
import { PrintButton, PrintHead, shortSource, usePrintMeta, useTenantName } from '../components/Print'

/**
 * The manager's digest: what moved, what is in warning, what is waiting on a
 * person, and the few actions worth the most, branch by branch.
 *
 * It reads the same month source as every other screen, so a branch here shows
 * the figures the rollup and the simulator show. The stored figures are
 * monthly, so the screen says that plainly instead of pretending to a week of
 * data that does not exist, and a branch with nothing to report says so rather
 * than being padded out.
 */
const TOLERANCE = 3 // percent change worth a manager's attention

/** Counted nouns differ by number, and Arabic has more forms than English. */
function plural(n, lang) {
  const cat = (() => {
    try {
      return new Intl.PluralRules(lang).select(n)
    } catch (e) {
      return n === 1 ? 'one' : 'other'
    }
  })()
  return ['zero', 'one', 'two', 'few', 'many'].includes(cat) ? cat : 'other'
}

export default function Digest() {
  const { t, fmt, pick, lang } = useLocale()
  const { branches, plans, months, month, setMonth } = useData()
  const { sector } = useSector()
  const src = useMonthSource()
  const branchWord = useTerm('branches', t('sec.branchWord'))
  const [scope, setScope] = useState('all')
  const [copied, setCopied] = useState('')
  const messageRef = useRef(null)

  const model = useMemo(() => {
    if (!month) return null
    const rows = src.rowsFor(month)
    const prevKey = prevMonth(month)
    const prevRows = months.includes(prevKey) ? src.rowsFor(prevKey) : []
    const prevById = new Map(prevRows.map((r) => [r.id, r]))
    const alerts = sector ? sectorAlerts(rows, sector, month) : []
    const waiting = (src.entries || []).filter(
      (e) => e.period === month && ['submitted', 'pending_approval', 'under_review'].includes(String(e.status || '').toLowerCase()),
    )
    const amount = (e) => (Number.isFinite(+e.reportingAmount) ? +e.reportingAmount : Number.isFinite(+e.netAmount) ? +e.netAmount : 0)

    const cards = rows.map((r) => {
      const prev = prevById.get(r.id) || null
      // A month-on-month move only means something when both months come from
      // the same source. Comparing approved entries with imported history would
      // report a change caused by the source switch, not by the business.
      const sameSource = prev ? prev.source === r.source : false
      const moves = []
      if (sameSource && prev.revenue > 0) moves.push({ key: 'revenue', v: (r.revenue - prev.revenue) / prev.revenue, now: r.revenue, was: prev.revenue })
      if (sameSource && prev.cost > 0) moves.push({ key: 'cost', v: (r.cost - prev.cost) / prev.cost, now: r.cost, was: prev.cost })
      if (sameSource && Math.abs(prev.profit) > 0) moves.push({ key: 'profit', v: (r.profit - prev.profit) / Math.abs(prev.profit), now: r.profit, was: prev.profit })
      const biggest = moves.sort((a, b) => Math.abs(b.v) - Math.abs(a.v))[0] || null
      // The message compares like with like: when this month comes from approved
      // entries and the month before from imported history, the move would be a
      // change of source, so it looks back for the nearest month from the same
      // source instead of reporting a change the business did not make.
      const msgPrev = (() => {
        if (sameSource && prev) return { row: prev, month: prevKey }
        const at = months.indexOf(month)
        for (let i = at - 1; i >= 0; i -= 1) {
          const cand = src.rowsFor(months[i]).find((x) => x.id === r.id)
          if (cand && cand.source === r.source) return { row: cand, month: months[i] }
        }
        return null
      })()
      const msgMoves = []
      if (msgPrev) {
        const p = msgPrev.row
        if (p.revenue > 0) msgMoves.push({ key: 'revenue', v: (r.revenue - p.revenue) / p.revenue, now: r.revenue, was: p.revenue })
        if (p.cost > 0) msgMoves.push({ key: 'cost', v: (r.cost - p.cost) / p.cost, now: r.cost, was: p.cost })
        if (Math.abs(p.profit) > 0) msgMoves.push({ key: 'profit', v: (r.profit - p.profit) / Math.abs(p.profit), now: r.profit, was: p.profit })
        msgMoves.sort((a, b) => Math.abs(b.v) - Math.abs(a.v))
      }
      const notable = (biggest && Math.abs(biggest.v) * 100 >= TOLERANCE) || false
      const branchAlerts = alerts.filter((a) => String(a.branchId || a.branch || '') === String(r.id))
      const branchWaiting = waiting.filter((e) => String(e.branchId || '') === String(r.id))
      const branchPlans = (plans || [])
        .filter(
          (p) =>
            String(p.branchId || '') === String(r.id) &&
            !['done', 'completed', 'closed'].includes(String(p.status || '').toLowerCase()),
        )
        .sort((a, b) => Number(b.expectedImpact || b.impact || 0) - Number(a.expectedImpact || a.impact || 0))
        .slice(0, 3)
      const sourceChanged = Boolean(prev) && !sameSource
      return { row: r, prev, moves, biggest, msgMoves, msgPrevMonth: msgPrev ? msgPrev.month : null, notable, sourceChanged, alerts: branchAlerts, waiting: branchWaiting, plans: branchPlans, quiet: !notable && !sourceChanged && !branchAlerts.length && !branchWaiting.length }
    })

    const ordered = [...cards].sort((a, b) => Number(a.quiet) - Number(b.quiet) || b.row.profit - a.row.profit)
    return {
      rows,
      cards: ordered,
      group: summarise(rows),
      prevKey,
      alerts,
      waiting,
      quiet: ordered.filter((c) => c.quiet).length,
      waitingValue: waiting.reduce((a, e) => a + amount(e), 0),
    }
  }, [month, months, plans, sector, src])

  // The digest prints as a manager's one-pager: company, period, where the
  // figures came from, then every branch card in the same order as the screen.
  const printTenant = useTenantName()
  const printPeriod = month ? fmt.monthLabel(month) : ''
  const scopeRow = model ? (model.cards.find((c) => c.row.id === scope) || {}).row : null
  const printScope = scope === 'all' ? t('dig.allBranches', { word: branchWord }) : pick(scopeRow || {}, 'name')
  const printSource = [shortSource(src.infoFor(month), { t, fmt }), t('dig.kpi.warningsHint')]
    .filter(Boolean)
    .join(' · ')
  usePrintMeta({ head: `${printTenant} · ${t('dig.title')}`, period: printPeriod, source: printSource })

  if (!month || !model) return <Empty title={t('common.noData')} />
  const shown = scope === 'all' ? model.cards : model.cards.filter((c) => c.row.id === scope)

  // A message a manager can send as it stands: the two figures that moved, one
  // action, and where the figures came from. Nothing it says is missing from
  // the rows behind it, so it cannot promise a number the screen does not show.
  const metricLabel = (id) => {
    const def = ((sector && sector.metrics) || []).find((m) => m.id === id)
    if (!def) return id
    return lang === 'ar' ? def.nameAr || def.name || id : def.name || def.nameAr || id
  }
  const messageCard = scope === 'all' ? null : model.cards.find((c) => c.row.id === scope) || null
  const messageLines = (() => {
    if (!messageCard) return []
    const lines = [t('dig.msg.head', { branch: pick(messageCard.row, 'name'), month: fmt.monthLabel(month) })]
    const two = (messageCard.msgMoves || []).slice(0, 2)
    if (two.length && messageCard.msgPrevMonth) {
      lines.push(t('dig.msg.comparedTo', { month: fmt.monthLabel(messageCard.msgPrevMonth) }))
    }
    for (const m of two) {
      lines.push(
        t('dig.msg.moved', {
          metric: t(`dig.msg.metric.${m.key}`),
          was: fmt.money(m.was),
          now: fmt.money(m.now),
          pct: `${m.v >= 0 ? '+' : '−'}${fmt.pct(Math.abs(m.v) * 100)}`,
        }),
      )
    }
    if (!two.length) {
      lines.push(
        messageCard.sourceChanged
          ? t('dig.msg.sourceChanged', { month: fmt.monthLabel(model.prevKey) })
          : t('dig.msg.noMove'),
      )
    }
    const plan = messageCard.plans && messageCard.plans[0]
    const alert = messageCard.alerts && messageCard.alerts[0]
    if (plan) lines.push(t('dig.msg.action', { action: pick(plan, 'title') || plan.titleEn || plan.id }))
    else if (alert) {
      lines.push(
        t('dig.msg.action', {
          action: (() => {
            const name = metricLabel(alert.metricId || alert.metric)
            const value = fmt.num(alert.value)
            if (alert.threshold == null) return t('dig.msg.actionAlertNoLimit', { metric: name, value })
            const limit = fmt.num(alert.threshold)
            // Sitting exactly on the level is not "past" it, and saying so would
            // be the kind of small overstatement a manager would have to correct.
            return String(value) === String(limit)
              ? t('dig.msg.actionAlertAtLimit', { metric: name, value, limit })
              : t('dig.msg.actionAlert', { metric: name, value, limit })
          })(),
        }),
      )
    } else lines.push(t('dig.msg.action', { action: t('dig.msg.actionNone') }))
    const source = shortSource(src.infoFor(month), { t, fmt })
    if (source) lines.push(source)
    return lines
  })()
  // The clipboard API can be refused (permission, insecure context). Rather than
  // a button that looks dead, fall back to selecting the text so a plain Ctrl+C
  // works, and say which happened.
  const copyMessage = async () => {
    const text = messageLines.join('\n')
    try {
      await navigator.clipboard.writeText(text)
      setCopied('done')
    } catch (e) {
      try {
        const node = messageRef.current
        if (node) {
          const range = document.createRange()
          range.selectNodeContents(node)
          const sel = window.getSelection()
          sel.removeAllRanges()
          sel.addRange(range)
          setCopied(document.execCommand('copy') ? 'done' : 'manual')
        } else setCopied('manual')
      } catch (e2) {
        setCopied('manual')
      }
    }
    setTimeout(() => setCopied(''), 4000)
  }

  return (
    <div className="rise">
      <PageIntro title={t('dig.title')} subtitle={t('dig.sub')}>
        <PrintButton />
        <select className="input" value={month || ''} onChange={(e) => setMonth(e.target.value)} aria-label={t('common.period')}>
          {(months || []).map((m) => (
            <option key={m} value={m}>
              {fmt.monthLabel(m)}
            </option>
          ))}
        </select>
      </PageIntro>

      <PrintHead tenant={printTenant} title={t('dig.title')} period={printPeriod} scope={printScope} />
      <MonthSourceNote info={src.infoFor(month)} />

      {scope !== 'all' && (
        <Panel className="mt-4" title={t('dig.msg.title')} hint={t('dig.msg.hint')}>
          <div ref={messageRef} className="rounded-lg border border-[var(--line)] bg-[var(--neutral-soft)] p-3 text-[12.5px] leading-relaxed">
            {messageLines.map((line, i) => (
              <p key={i} className={i === 0 ? 'font-medium' : 'mt-1'}>
                {line}
              </p>
            ))}
          </div>
          <button type="button" onClick={copyMessage} className="btn btn-secondary mt-3 text-[12px]">
            {copied === 'done' ? t('dig.msg.copied') : copied === 'manual' ? t('dig.msg.copyManual') : t('dig.msg.copy')}
          </button>
        </Panel>
      )}

      <Grid cols={4} className="mt-3">
        <Kpi label={t('dig.kpi.branches')} value={fmt.num(model.rows.length)} tone="neutral" hint={t('dig.kpi.branchesHint', { quiet: fmt.num(model.quiet) })} />
        <Kpi label={t('dig.kpi.warnings')} value={fmt.num(model.alerts.length)} tone={model.alerts.length ? 'warn' : 'pos'} hint={t('dig.kpi.warningsHint')} />
        <Kpi label={t('dig.kpi.waiting')} value={fmt.num(model.waiting.length)} tone={model.waiting.length ? 'warn' : 'pos'} hint={t('dig.kpi.waitingHint', { value: fmt.money(model.waitingValue) })} />
        <Kpi label={t('dig.kpi.profit')} value={fmt.money(model.group.profit)} tone={model.group.profit >= 0 ? 'pos' : 'neg'} hint={t('dig.kpi.profitHint')} />
      </Grid>

      <Panel className="mt-4" title={t('dig.list.title')} hint={t('dig.list.hint')}>
        <div className="mb-3">
          <select className="input" value={scope} onChange={(e) => setScope(e.target.value)} aria-label={t('dig.allBranches', { word: branchWord })}>
            <option value="all">{t('dig.allBranches', { word: branchWord })}</option>
            {model.cards.map((c) => (
              <option key={c.row.id} value={c.row.id}>
                {pick(c.row, 'name') || c.row.id}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-3">
          {shown.map((c) => (
            <div key={c.row.id} className="rounded-xl border border-[var(--line)] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[13px] font-medium">{pick(c.row, 'name') || c.row.id}</div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {c.sourceChanged && <Badge tone="info">{t('src.changed')}</Badge>}
                  {c.biggest && c.notable && (
                    <Badge tone={c.biggest.key === 'cost' ? (c.biggest.v >= 0 ? 'warn' : 'pos') : c.biggest.v >= 0 ? 'pos' : 'warn'}>
                      {t(`dig.move.${c.biggest.key}`, { pct: fmt.pct(Math.abs(c.biggest.v) * 100) })}
                    </Badge>
                  )}
                  {c.quiet && <Badge tone="neutral">{t('dig.quietBadge')}</Badge>}
                  {c.alerts.length > 0 && <Badge tone="warn">{t('dig.badge.warnings', { n: fmt.num(c.alerts.length) })}</Badge>}
                  {c.waiting.length > 0 && <Badge tone="info">{t('dig.badge.waiting', { n: fmt.num(c.waiting.length) })}</Badge>}
                </div>
              </div>

              <p className="mt-2 text-[12px] leading-relaxed">
                {c.biggest && c.notable
                  ? t(`dig.why.${c.biggest.key}`, {
                      now: fmt.money(c.biggest.key === 'cost' ? c.row.cost : c.row[c.biggest.key]),
                      was: fmt.money(c.biggest.key === 'cost' ? c.prev?.cost || 0 : c.prev?.[c.biggest.key] || 0),
                      pct: fmt.pct(Math.abs(c.biggest.v) * 100),
                    })
                  : c.sourceChanged
                    ? t('dig.why.sourceChanged')
                    : t('dig.why.quiet')}
              </p>

              {c.alerts.length > 0 && (
                <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--warn)]">
                  {t('dig.alertsLine', {
                    list: c.alerts
                      .slice(0, 3)
                      .map((a) => `${metricLabel(a.metricId || a.metric)} ${a.value != null ? fmt.num(a.value) : ''}`.trim())
                      .join(' · '),
                  })}
                </p>
              )}

              {c.waiting.length > 0 && (
                <p className="mt-1 text-[11.5px] leading-relaxed">
                  {t(`dig.waitingLine.${plural(c.waiting.length, lang)}`, { n: fmt.num(c.waiting.length) })}
                </p>
              )}

              {c.plans.length > 0 && (
                <ul className="mt-1 list-disc ps-5 text-[11.5px] leading-relaxed">
                  {c.plans.map((p) => (
                    <li key={p.id}>
                      {pick(p, 'title') || p.titleEn || p.id}
                      {Number.isFinite(Number(p.expectedImpact)) ? ` · ${fmt.money(Number(p.expectedImpact))}` : ''}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </Panel>

      <Panel className="mt-4" title={t('dig.note.title')}>
        <p className="text-[12px] leading-relaxed text-[var(--muted)]">{t('dig.note.body')}</p>
      </Panel>
    </div>
  )
}

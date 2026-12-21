import React, { useMemo, useState } from 'react'
import { CheckCircle2, Lock, Unlock } from 'lucide-react'
import { Badge, Empty, Grid, Kpi, PageIntro, Panel } from '../../components/Ui'
import { Field, Modal, NoAccess, Notice, TextInput } from '../../components/GovUi'
import { useLocale } from '../../i18n/LocaleProvider'
import { FileDown } from 'lucide-react'
import { exportReport } from '../../data/reportDoc'
import { useGovernance } from '../../data/GovernanceProvider'
import { useCost } from '../../data/CostProvider'
import { CLOSE_STEPS, closingState, round2 } from '../../data/costModel'
import { Money, PeriodPicker, refuseText, useCostCopy } from '../../components/cost/Parts'

export default function Closing() {
  const { fmt, lang } = useLocale()
  const c = useCostCopy()
  const { can } = useGovernance()
  const { entries, runs, periods, periodsAvailable, companyFor, savePeriod, busy } = useCost()

  const [period, setPeriod] = useState(periodsAvailable[periodsAvailable.length - 1] || '')
  const [pdfBusy, setPdfBusy] = useState(false)
  const [notice, setNotice] = useState(null)
  const [reopen, setReopen] = useState(null)
  const [reason, setReason] = useState('')

  const mayClose = can('financial.approve')
  const mayView = can('financial.view')

  const record = useMemo(() => (periods || []).find((p) => p.period === period) || null, [periods, period])
  const checklist = (record && record.checklist) || {}
  const closed = record && record.status === 'closed'

  const periodEntries = useMemo(() => (entries || []).filter((e) => e.period === period), [entries, period])
  const periodRuns = useMemo(() => (runs || []).filter((r) => r.period === period), [runs, period])
  const company = useMemo(() => (period ? companyFor(period) : null), [period, companyFor])

  const state = useMemo(
    () =>
      closingState({
        period,
        entries: periodEntries,
        runs: periodRuns,
        reconciliation: company ? { difference: company.difference } : null,
        checklist,
      }),
    [period, periodEntries, periodRuns, company, checklist],
  )

  const toggleStep = async (id) => {
    if (!mayClose || closed) return
    const next = { ...checklist, [id]: !checklist[id] }
    const result = await savePeriod({ period, status: 'open', checklist: next })
    if (!result.ok) return setNotice({ tone: 'neg', text: refuseText(c, result.error) })
  }

  const doClose = async () => {
    if (!state.canClose) return setNotice({ tone: 'neg', text: c('cost.close.blocked') })
    const result = await savePeriod({
      period,
      status: 'closed',
      checklist,
      closedAt: new Date().toISOString(),
      snapshot: company
        ? {
            netRevenue: company.netRevenue,
            grossProfit: company.grossProfit,
            operatingProfit: company.operatingProfit,
            netProfit: company.netProfit,
            branches: company.branchCount,
            takenAt: new Date().toISOString(),
          }
        : null,
    })
    if (!result.ok) return setNotice({ tone: 'neg', text: refuseText(c, result.error) })
    setNotice({ tone: 'pos', text: c('cost.close.done') })
  }

  const doReopen = async () => {
    if (!reason.trim()) return
    const result = await savePeriod({
      period,
      status: 'reopened',
      checklist,
      reopenedAt: new Date().toISOString(),
      reopenReason: reason,
    })
    if (!result.ok) return setNotice({ tone: 'neg', text: refuseText(c, result.error) })
    setReopen(null)
    setReason('')
    setNotice({ tone: 'pos', text: c('cost.close.reopened') })
  }

  if (!mayView) return <NoAccess title={c('cost.close.title')} hint={c('cost.common.readOnly')} />

  return (
    <div className="rise">
      <PageIntro title={c('cost.close.title')} subtitle={c('cost.close.sub')}>
        <div className="flex flex-wrap items-center gap-2">
          <PeriodPicker periods={periodsAvailable} value={period} onChange={setPeriod} label={c('cost.common.period')} />
          <button
            type="button"
            className="btn btn-ghost"
            disabled={!period || pdfBusy}
            onClick={async () => {
              setPdfBusy(true)
              try {
                await exportReport('closing', {
                    period,
                    periodLabel: fmt.monthLabel(period),
                    company: { en: 'Al Waha Trading', ar: 'الواحة للتجارة' },
                    statusLabel: closed ? (lang === 'ar' ? 'مقفلة' : 'Closed') : (lang === 'ar' ? 'مفتوحة' : 'Open'),
                    doneCount: state.doneCount,
                    totalSteps: state.totalSteps,
                    entryCount: state.counts.entries,
                    state: state.blockers.length ? 'incomplete' : 'complete',
                    steps: state.steps.map((s) => ({ step: c(`cost.close.step.${s.id}`), done: s.done ? (lang === 'ar' ? 'نعم' : 'Yes') : (lang === 'ar' ? 'لا' : 'No') })),
                    blockers: state.blockers.map((b) => ({
                      label: c(`cost.close.blocker.${b.id}`, { n: b.count, amount: fmt.money ? fmt.money(b.amount) : b.amount }),
                      count: b.count == null ? b.amount : b.count,
                    })),
                  }, lang)
              } finally {
                setPdfBusy(false)
              }
            }}
          >
            <FileDown size={14} /> {lang === 'ar' ? 'تصدير PDF' : 'Export PDF'}
          </button>

          {closed ? (
            <Badge tone="pos">
              <Lock size={11} className="me-1" /> {c('cost.close.closed')}
            </Badge>
          ) : (
            <Badge tone="neutral">{c('cost.close.open')}</Badge>
          )}
        </div>
      </PageIntro>

      {notice ? (
        <Notice tone={notice.tone === 'neg' ? 'neg' : 'pos'} className="mb-3">
          {notice.text}
        </Notice>
      ) : null}

      <Grid cols={4}>
        <Kpi label={c('cost.close.steps')} value={`${fmt.num(state.doneCount)} / ${fmt.num(state.totalSteps)}`} />
        <Kpi label={c('cost.close.blockers')} value={fmt.num(state.blockers.length)} tone={state.blockers.length ? 'warn' : 'pos'} />
        <Kpi label={c('cost.close.entries')} value={fmt.num(state.counts.entries)} hint={c('cost.close.drafts', { n: fmt.num(state.counts.draft) })} />
        <Kpi
          label={c('cost.close.result')}
          value={company && company.netProfit != null ? fmt.moneyCompact(company.netProfit) : '—'}
          tone={company && company.netProfit != null && company.netProfit < 0 ? 'neg' : 'pos'}
        />
      </Grid>

      {state.blockers.length ? (
        <Notice tone="warn" className="mt-3">
          <div className="space-y-1">
            <div className="font-medium">{c('cost.close.blocked')}</div>
            {state.blockers.map((b) => (
              <div key={b.id} className="text-[11.5px]">
                {c(`cost.close.blocker.${b.id}`, { n: b.count == null ? '' : fmt.num(b.count), amount: b.amount == null ? '' : fmt.moneyNumber(b.amount) })}
              </div>
            ))}
          </div>
        </Notice>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 mt-3">
        <Panel className="lg:col-span-2" title={c('cost.close.checklist')} hint={c('cost.close.checklistHint')}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {CLOSE_STEPS.map((id) => {
              const done = Boolean(checklist[id])
              return (
                <button
                  key={id}
                  onClick={() => toggleStep(id)}
                  disabled={!mayClose || closed}
                  className={`flex items-center gap-2 rounded-md border px-2 py-1.5 text-start text-[11.5px] ${
                    done ? 'border-[var(--line-strong)] bg-[var(--bg)] text-[var(--ink)]' : 'border-[var(--line)] text-[var(--ink-soft)]'
                  } ${!mayClose || closed ? 'opacity-70' : ''}`}
                >
                  <span className={`grid h-4 w-4 place-items-center rounded-full border ${done ? 'border-teal-600 bg-teal-600 text-white' : 'border-[var(--line-strong)]'}`}>
                    {done ? <CheckCircle2 size={10} /> : null}
                  </span>
                  {c(`cost.close.step.${id}`)}
                </button>
              )
            })}
          </div>
        </Panel>

        <div className="space-y-3">
          <Panel title={c('cost.close.actions')}>
            {mayClose ? (
              <div className="space-y-2">
                <button className="btn btn-primary w-full" onClick={doClose} disabled={busy || closed || !state.canClose}>
                  <Lock size={13} className="me-1" /> {c('cost.close.close')}
                </button>
                <button className="btn w-full" onClick={() => setReopen(true)} disabled={busy || !closed}>
                  <Unlock size={13} className="me-1" /> {c('cost.close.reopen')}
                </button>
              </div>
            ) : (
              <p className="text-[11.5px] text-[var(--muted)]">{c('cost.common.readOnly')}</p>
            )}
            <p className="text-[10.5px] text-[var(--muted)] mt-3 leading-snug">{c('cost.close.note')}</p>
          </Panel>

          <Panel title={c('cost.close.snapshot')} hint={closed ? c('cost.close.closed') : c('cost.close.notYet')}>
            {record && record.snapshot ? (
              <div className="space-y-2 text-[12px]">
                <Row label={c('cost.pnl.netRevenue')} value={record.snapshot.netRevenue} />
                <Row label={c('cost.pnl.stage.gross')} value={record.snapshot.grossProfit} />
                <Row label={c('cost.pnl.stage.operating')} value={record.snapshot.operatingProfit} />
                <Row label={c('cost.pnl.stage.net')} value={record.snapshot.netProfit} />
              </div>
            ) : (
              <p className="text-[11.5px] text-[var(--muted)]">{c('cost.close.noSnapshot')}</p>
            )}
          </Panel>
        </div>
      </div>

      <Modal
        open={Boolean(reopen)}
        onClose={() => setReopen(null)}
        title={c('cost.close.reopen')}
        footer={
          <div className="flex items-center justify-end gap-2">
            <button className="btn" onClick={() => setReopen(null)}>{c('cost.common.cancel')}</button>
            <button className="btn btn-primary" onClick={doReopen} disabled={!reason.trim() || busy}>
              {c('cost.common.save')}
            </button>
          </div>
        }
      >
        <Field label={c('cost.close.reopenReason')} hint={c('cost.close.reopenHint')}>
          <TextInput value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </Modal>
    </div>
  )
}

function Row({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-[var(--ink-soft)]">{label}</span>
      <Money value={value} />
    </div>
  )
}

import React, { useMemo, useState } from 'react'
import { Plus } from 'lucide-react'
import { Badge, Bar, Empty, Grid, Kpi, PageIntro, Panel } from '../components/Ui'
import { Field, Modal, NoAccess, Notice, Select, TextInput } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { useFinance } from '../data/FinanceProvider'
import { CATEGORIES, budgetFigure, round2 } from '../data/finance'

export default function FinanceBudgets() {
  const { t, fmt, pick } = useLocale()
  const {
    can,
    me,
    branches,
    visibleBranchIds,
    months,
    budgetLines,
    revisions,
    visibleEntries,
    settings,
    saveBudgetLine,
    addRevision,
    approveRevision,
    busy,
  } = useFinance()

  const [period, setPeriod] = useState(months && months.length ? months[months.length - 1] : new Date().toISOString().slice(0, 7))
  const [adding, setAdding] = useState(false)
  const [revisionFor, setRevisionFor] = useState(null)
  const [form, setForm] = useState({ branchId: '', category: 'rent', amount: '', note: '' })
  const [revisionAmount, setRevisionAmount] = useState('')
  const [revisionNote, setRevisionNote] = useState('')
  const [message, setMessage] = useState(null)

  const scopedBranches = (branches || []).filter((b) => (visibleBranchIds || []).includes(b.id))
  const expenseCats = CATEGORIES.filter((c) => c.type === 'expense')

  const rows = useMemo(() => {
    return budgetLines
      .filter((line) => line.period === period)
      .filter((line) => (visibleBranchIds || []).includes(line.branchId))
      .map((line) => ({
        ...line,
        branch: (branches || []).find((b) => b.id === line.branchId),
        fig: budgetFigure(line, revisions, visibleEntries),
        pendingRevisions: revisions.filter((r) => r.budgetLineId === line.id && r.status === 'pending'),
      }))
      .sort((a, b) => String(a.branchId).localeCompare(String(b.branchId)))
  }, [budgetLines, revisions, visibleEntries, period, visibleBranchIds, branches])

  const totals = rows.reduce(
    (acc, row) => ({
      budget: round2(acc.budget + row.fig.totalBudget),
      actual: round2(acc.actual + row.fig.actual),
      pending: round2(acc.pending + row.fig.pending),
      available: round2(acc.available + row.fig.available),
    }),
    { budget: 0, actual: 0, pending: 0, available: 0 },
  )

  if (!can('financial.view')) return <NoAccess title={t('fc.noPermTitle')} hint={t('fc.noPermHint')} />

  const onCreate = async () => {
    const line = {
      period,
      branchId: form.branchId,
      category: form.category,
      amount: Number(form.amount),
      note: form.note,
      currency: settings.referenceCurrency,
    }
    if (!line.branchId || !(line.amount > 0)) {
      setMessage({ tone: 'warn', text: t('fc.budEmptyHint') })
      return
    }
    const result = await saveBudgetLine(line)
    setMessage(
      result.ok ? { tone: 'info', text: t('fc.budSaved') } : { tone: 'warn', text: t(`fc.v.${result.error.code}`, result.error.vars) },
    )
    if (result.ok) {
      setAdding(false)
      setForm({ branchId: '', category: 'rent', amount: '', note: '' })
    }
  }

  const onRevision = async () => {
    const result = await addRevision({ budgetLineId: revisionFor.id, amount: Number(revisionAmount), note: revisionNote })
    setMessage(
      result.ok ? { tone: 'info', text: t('fc.budRevisionNote') } : { tone: 'warn', text: t(`fc.v.${result.error.code}`, result.error.vars) },
    )
    if (result.ok) {
      setRevisionFor(null)
      setRevisionAmount('')
      setRevisionNote('')
    }
  }

  return (
    <div className="rise">
      <PageIntro title={t('fc.budTitle')} subtitle={t('fc.budSub')}>
        <Select
          className="!h-8 !text-[11.5px] !w-auto"
          value={period}
          onChange={(e) => setPeriod(e.target.value)}
          options={(months || []).slice().reverse().map((m) => ({ value: m, label: fmt.monthLabel(m) }))}
        />
        <button type="button" className="btn btn-primary !h-8 !text-[11.5px]" onClick={() => setAdding(true)}>
          <Plus size={13} /> {t('fc.budAdd')}
        </button>
      </PageIntro>

      {message ? <Notice tone={message.tone === 'info' ? 'info' : 'warn'}>{message.text}</Notice> : null}

      <Grid cols={4} className="mt-3">
        <Kpi label={t('fc.budOriginal')} value={fmt.moneyCompact(totals.budget)} tone="info" hint={t('fc.repMeta', { period: fmt.monthLabel(period), currency: settings.referenceCurrency, scope: t('scope.tenant') })} />
        <Kpi label={t('fc.budActual')} value={fmt.moneyCompact(totals.actual)} tone="teal" hint={t('fc.repApprovedOnly')} />
        <Kpi label={t('fc.budPending')} value={fmt.moneyCompact(totals.pending)} tone="warn" hint={t('fc.budSub')} />
        <Kpi label={t('fc.budAvailable')} value={fmt.moneyCompact(totals.available)} tone={totals.available < 0 ? 'neg' : 'pos'} />
      </Grid>

      <Panel className="mt-3" bodyClass="!p-0" title={t('fc.budTitle')} hint={t('fc.budTableNote')}>
        {rows.length === 0 ? (
          <Empty title={t('fc.budEmpty')} hint={t('fc.budEmptyHint')} />
        ) : (
          <div className="tbl-scroll">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{t('fc.colBranch')}</th>
                  <th>{t('fc.colCategory')}</th>
                  <th className="text-end">{t('fc.budOriginal')}</th>
                  <th className="text-end">{t('fc.budRevisions')}</th>
                  <th className="text-end">{t('fc.budActual')}</th>
                  <th className="text-end">{t('fc.budPending')}</th>
                  <th className="text-end">{t('fc.budAvailable')}</th>
                  <th>{t('fc.budUtil')}</th>
                  <th className="text-end">{t('fc.colActions')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td className="text-[11.5px] text-[var(--ink)]">{row.branch ? pick(row.branch, 'name') : row.branchId}</td>
                    <td className="text-[11px] text-[var(--muted)]">{t((CATEGORIES.find((c) => c.id === row.category) || {}).labelKey || '')}</td>
                    <td className="text-end num text-[11.5px]">{fmt.moneyNumber(row.fig.original)}</td>
                    <td className="text-end num text-[11px] text-[var(--muted)]">
                      {row.fig.approvedRevisions ? fmt.moneyNumber(row.fig.approvedRevisions) : '—'}
                      {row.fig.pendingRevisions ? (
                        <span className="block text-[9.5px] text-[var(--warn)]">+{fmt.moneyNumber(row.fig.pendingRevisions)}</span>
                      ) : null}
                    </td>
                    <td className="text-end num text-[11.5px]">{fmt.moneyNumber(row.fig.actual)}</td>
                    <td className="text-end num text-[11px] text-[var(--warn)]">{row.fig.pending ? fmt.moneyNumber(row.fig.pending) : '—'}</td>
                    <td className={`text-end num text-[11.5px] ${row.fig.over ? 'text-[#b91c1c] font-medium' : ''}`}>
                      {fmt.moneyNumber(row.fig.available)}
                    </td>
                    <td className="min-w-[110px]">
                      <div className="flex items-center gap-1.5">
                        <Bar value={row.fig.utilization} tone={row.fig.over ? 'neg' : row.fig.utilization > 85 ? 'warn' : 'teal'} />
                        <span className="text-[10px] text-[var(--muted)] num w-9 text-end">{fmt.pct(row.fig.utilization, 0)}</span>
                      </div>
                      {row.fig.over ? <Badge tone="neg" className="mt-1">{t('fc.budOver')}</Badge> : null}
                    </td>
                    <td className="text-end">
                      <div className="flex items-center justify-end gap-1">
                        {row.pendingRevisions.map((rev) => (
                          <button
                            key={rev.id}
                            type="button"
                            className="btn !h-7 !text-[10px]"
                            disabled={!can('financial.approve') || busy}
                            onClick={async () => {
                              const result = await approveRevision(rev)
                              setMessage(
                                result.ok
                                  ? { tone: 'info', text: t('fc.budRevisionApproved') }
                                  : { tone: 'warn', text: t(`fc.v.${result.error.code}`, result.error.vars) },
                              )
                            }}
                          >
                            {t('fc.budApproveRevision')} · {fmt.moneyNumber(rev.amount)}
                          </button>
                        ))}
                        <button
                          type="button"
                          className="btn !h-7 !text-[10.5px]"
                          onClick={() => {
                            setRevisionFor(row)
                            setRevisionAmount('')
                            setRevisionNote('')
                          }}
                        >
                          {t('fc.budAddRevision')}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <p className="text-[10.5px] text-[var(--muted)] mt-2">{t('fc.budRevisionNote')}</p>

      <Modal open={adding} onClose={() => setAdding(false)} title={t('fc.budAdd')} subtitle={fmt.monthLabel(period)}>
        <div className="space-y-3">
          <Field label={t('fc.f.branch')}>
            <Select
              value={form.branchId}
              onChange={(e) => setForm((f) => ({ ...f, branchId: e.target.value }))}
              options={[{ value: '', label: '—' }, ...scopedBranches.map((b) => ({ value: b.id, label: `${b.code} · ${pick(b, 'name')}` }))]}
            />
          </Field>
          <Field label={t('fc.f.category')}>
            <Select
              value={form.category}
              onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
              options={expenseCats.map((c) => ({ value: c.id, label: t(c.labelKey) }))}
            />
          </Field>
          <Field label={t('fc.budAmount')}>
            <TextInput type="number" inputMode="decimal" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} />
          </Field>
          <Field label={t('fc.budNote')}>
            <TextInput value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} />
          </Field>
          <div className="flex items-center justify-end gap-2">
            <button type="button" className="btn !h-8 !text-[11.5px]" onClick={() => setAdding(false)}>
              {t('common.cancel')}
            </button>
            <button type="button" className="btn btn-primary !h-8 !text-[11.5px]" disabled={busy} onClick={onCreate}>
              {t('fc.budAdd')}
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={Boolean(revisionFor)} onClose={() => setRevisionFor(null)} title={t('fc.budAddRevision')} subtitle={revisionFor ? `${revisionFor.branchId} · ${revisionFor.period}` : ''}>
        <div className="space-y-3">
          <Field label={t('fc.budAmount')} hint={t('fc.budRevisionNote')}>
            <TextInput type="number" inputMode="decimal" value={revisionAmount} onChange={(e) => setRevisionAmount(e.target.value)} />
          </Field>
          <Field label={t('fc.budNote')}>
            <TextInput value={revisionNote} onChange={(e) => setRevisionNote(e.target.value)} />
          </Field>
          <div className="flex items-center justify-end gap-2">
            <button type="button" className="btn !h-8 !text-[11.5px]" onClick={() => setRevisionFor(null)}>
              {t('common.cancel')}
            </button>
            <button type="button" className="btn btn-primary !h-8 !text-[11.5px]" disabled={busy || !(Number(revisionAmount) > 0)} onClick={onRevision}>
              {t('fc.budAddRevision')}
            </button>
          </div>
        </div>
      </Modal>

      {me && !can('financial.approve') ? (
        <p className="text-[10.5px] text-[var(--muted)] mt-2">{t('fc.budNoPerm')}</p>
      ) : null}
    </div>
  )
}

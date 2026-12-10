import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronRight, Clock, FileEdit } from 'lucide-react'
import { Badge, Empty, PageIntro, Panel } from '../components/Ui'
import { Drawer, Field, Modal, NoAccess, Notice, Tabs, TextInput } from '../components/GovUi'
import {
  DecisionDialog,
  RecordDetail,
  StatusPill,
  TypePill,
  moneyOf,
} from '../components/FinRecord'
import { useLocale } from '../i18n/LocaleProvider'
import { useFinance } from '../data/FinanceProvider'
import { approvalsNeeded, resolvePolicy } from '../data/finance'

export default function FinanceWorkflow({ initialTab = 'mine' }) {
  const { t, fmt, pick } = useLocale()
  const navigate = useNavigate()
  const {
    me,
    can,
    visibleEntries,
    operational,
    decide,
    decideOperational,
    actionsFor,
    operationalActionsFor,
    policies,
    savePolicy,
    busy,
    settings,
  } = useFinance()

  const [tab, setTab] = useState(initialTab)
  const [decision, setDecision] = useState(null)
  const [detail, setDetail] = useState(null)
  const [error, setError] = useState(null)
  const [policyDraft, setPolicyDraft] = useState({})
  const [policyMsg, setPolicyMsg] = useState(null)

  const lists = useMemo(() => {
    const mine = visibleEntries.filter((e) => e.createdBy === me?.id)
    const mineOps = operational.filter((e) => e.createdBy === me?.id)
    return {
      mine: [...mine, ...mineOps].sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))),
      review: visibleEntries.filter((e) => e.status === 'submitted' && e.createdBy !== me?.id),
      approval: visibleEntries.filter((e) => e.status === 'pending_approval' && e.createdBy !== me?.id),
      returned: visibleEntries.filter((e) => e.status === 'returned' && e.createdBy === me?.id),
    }
  }, [visibleEntries, operational, me])

  const allowed = can('financial.view') || can('operations.view')
  if (!allowed) return <NoAccess title={t('fc.noPermTitle')} hint={t('fc.noPermHint')} />

  const rows = lists[tab] || []
  const isOperational = (row) => Boolean(row.value !== undefined && !row.grossAmount)

  const act = async (action, note) => {
    const entry = decision.entry
    const fn = isOperational(entry) ? decideOperational : decide
    const result = await fn(entry, action.id, note)
    if (!result.ok) {
      setError(t(`fc.v.${result.error.code}`, result.error.vars))
      return
    }
    setDecision(null)
    setError(null)
  }

  const openDecision = (entry, action) => {
    setError(null)
    setDecision({ entry, action })
  }

  const policyRows = policies && policies.length ? policies : []

  return (
    <div className="rise">
      <PageIntro title={t('fc.wfTitle')} subtitle={t('fc.wfSub')}>
        <button type="button" className="btn !h-8 !text-[11.5px]" onClick={() => navigate('/finance/new')}>
          {t('nav.finNew')}
        </button>
      </PageIntro>

      <Tabs
        value={tab}
        onChange={(next) => {
          setTab(next)
          setError(null)
        }}
        tabs={[
          { id: 'mine', label: t('fc.tabMine'), count: lists.mine.length },
          { id: 'review', label: t('fc.tabReview'), count: lists.review.length },
          { id: 'approval', label: t('fc.tabApproval'), count: lists.approval.length },
          { id: 'returned', label: t('fc.tabReturned'), count: lists.returned.length },
        ]}
        className="mb-3"
      />

      {tab === 'approval' && policyRows.length ? (
        <Panel
          className="mb-3"
          title={t('fc.policyTitle')}
          hint={t('fc.policySub')}
          action={can('configuration.edit') ? null : <Badge tone="neutral">{t('fc.readOnly')}</Badge>}
        >
          {policyMsg ? <Notice tone={policyMsg.tone === 'pos' ? 'info' : 'warn'}>{policyMsg.text}</Notice> : null}
          <div className="space-y-2 mt-1">
            {policyRows.map((rule) => {
              const draft = policyDraft[rule.id] || {
                approvalsRequired: rule.approvalsRequired,
                approvalLimit: rule.approvalLimit,
              }
              return (
                <div key={rule.id} className="grid grid-cols-1 sm:grid-cols-[1fr_auto_auto_auto] items-end gap-2 rounded-[var(--radius-sm)] border border-[var(--line)] px-2.5 py-2">
                  <div className="min-w-0">
                    <p className="text-[11.5px] font-medium text-[var(--ink)] truncate">{pick(rule, 'name')}</p>
                    <p className="text-[10.5px] text-[var(--muted)] num">
                      {fmt.moneyNumber(rule.minAmount)} – {fmt.moneyNumber(rule.maxAmount)} {settings.referenceCurrency}
                    </p>
                  </div>
                  <Field label={t('fc.policyApprovals')}>
                    <TextInput
                      type="number"
                      min="1"
                      max="3"
                      className="!w-20"
                      disabled={!can('configuration.edit')}
                      value={draft.approvalsRequired}
                      onChange={(e) => setPolicyDraft((d) => ({ ...d, [rule.id]: { ...draft, approvalsRequired: e.target.value } }))}
                    />
                  </Field>
                  <Field label={t('fc.policyLimit')}>
                    <TextInput
                      type="number"
                      className="!w-28"
                      disabled={!can('configuration.edit')}
                      value={draft.approvalLimit}
                      onChange={(e) => setPolicyDraft((d) => ({ ...d, [rule.id]: { ...draft, approvalLimit: e.target.value } }))}
                    />
                  </Field>
                  <button
                    type="button"
                    className="btn !h-8 !text-[11.5px]"
                    disabled={!can('configuration.edit') || busy}
                    onClick={async () => {
                      const result = await savePolicy({
                        ...rule,
                        approvalsRequired: Number(draft.approvalsRequired),
                        approvalLimit: Number(draft.approvalLimit),
                      })
                      setPolicyMsg(
                        result.ok
                          ? { tone: 'pos', text: t('fc.policySaved') }
                          : { tone: 'neg', text: t(`fc.v.${result.error.code}`, result.error.vars) },
                      )
                    }}
                  >
                    {t('fc.savePolicy')}
                  </button>
                </div>
              )
            })}
          </div>
          {!can('configuration.edit') ? <p className="text-[10.5px] text-[var(--muted)] mt-2">{t('fc.policyNeedConfig')}</p> : null}
        </Panel>
      ) : null}

      <Panel bodyClass="!p-0" title={t(`fc.tab${tab.charAt(0).toUpperCase()}${tab.slice(1)}`)} hint={t('fc.count', { n: rows.length })}>
        {rows.length === 0 ? (
          <Empty title={t('fc.wfEmpty')} hint={t('fc.wfEmptyHint')} />
        ) : (
          <div className="tbl-scroll">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{t('fc.colRef')}</th>
                  <th>{t('fc.f.description')}</th>
                  <th>{t('fc.colBranch')}</th>
                  <th className="text-end">{t('fc.colAmount')}</th>
                  <th>{t('fc.colStatus')}</th>
                  <th>{t('fc.colUpdated')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const ops = isOperational(row)
                  const actions = ops ? operationalActionsFor(row) : actionsFor(row)
                  const available = actions.filter((a) => !a.blocked)
                  const policy = resolvePolicy(row.grossAmount || 0, policies)
                  return (
                    <tr key={row.id}>
                      <td className="num text-[11.5px] font-medium text-[var(--navy)] whitespace-nowrap">{row.ref}</td>
                      <td className="max-w-[220px]">
                        <span className="block truncate text-[11.5px] text-[var(--ink)]">{row.description || row.note || '—'}</span>
                        <span className="flex items-center gap-1.5 mt-0.5">
                          {ops ? <Badge tone="teal">{t((row.category && `fc.ocat.${row.category}`) || '')}</Badge> : <TypePill type={row.type} />}
                          {row.attachments && row.attachments.length ? (
                            <span className="text-[10px] text-[var(--muted)] num">{row.attachments.length} 📎</span>
                          ) : null}
                        </span>
                      </td>
                      <td className="text-[11.5px] text-[var(--muted)]">{pick(row, 'branchName') || row.branchId}</td>
                      <td className="text-end num text-[11.5px]">
                        {ops ? `${fmt.num1(row.value)} · ${t(row.unit || 'op.unit.count')}` : moneyOf(fmt, row)}
                      </td>
                      <td>
                        <StatusPill status={row.status} />
                        {row.status === 'pending_approval' && policy ? (
                          <span className="block mt-1 text-[9.5px] text-[var(--muted)] num">
                            {t('fc.approvalProgress', { n: (row.approvals || []).length, m: approvalsNeeded(policy) })}
                          </span>
                        ) : null}
                      </td>
                      <td className="text-[10.5px] text-[var(--muted)] whitespace-nowrap">{fmt.dateLabel(row.updatedAt || row.createdAt)}</td>
                      <td className="text-end">
                        <div className="flex items-center justify-end gap-1">
                          {(row.status === 'draft' || row.status === 'returned') && !ops ? (
                            <button
                              type="button"
                              className="btn !h-7 !text-[10.5px]"
                              onClick={() => navigate(`/finance/entry/${row.id}`)}
                            >
                              <FileEdit size={11} /> {t('common.edit')}
                            </button>
                          ) : null}
                          {available.length ? (
                            <button
                              type="button"
                              className="btn btn-primary !h-7 !text-[10.5px]"
                              onClick={() => openDecision(row, available[0])}
                            >
                              {t(available[0].labelKey)}
                            </button>
                          ) : null}
                          <button
                            type="button"
                            className="w-7 h-7 rounded hover:bg-[var(--neutral-soft)] flex items-center justify-center text-[var(--muted)]"
                            onClick={() => setDetail(row)}
                            aria-label={t('fc.detail')}
                          >
                            <ChevronRight size={14} className="rtl-flip" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {tab === 'review' || tab === 'approval' ? (
        <p className="text-[10.5px] text-[var(--muted)] mt-2 flex items-center gap-1.5">
          <Clock size={11} /> {t('fc.wfSub')}
        </p>
      ) : null}

      <Drawer open={Boolean(detail)} onClose={() => setDetail(null)} title={t('fc.detail')} subtitle={detail?.ref}>
        {detail ? (
          <RecordDetail
            entry={detail}
            actions={
              isOperational(detail)
                ? operationalActionsFor(detail).filter((a) => !a.blocked)
                : actionsFor(detail).filter((a) => !a.blocked)
            }
            onDecide={(entry, action) => {
              setDetail(null)
              openDecision(entry, action)
            }}
          />
        ) : null}
      </Drawer>

      <Modal
        open={Boolean(decision)}
        onClose={() => setDecision(null)}
        title={t('fc.decisionTitle', { ref: decision?.entry?.ref || '' })}
        width="lg"
      >
        {decision ? (
          <DecisionDialog
            entry={decision.entry}
            action={decision.action}
            error={error}
            busy={busy}
            onClose={() => setDecision(null)}
            onSubmit={(action, note) => act(action, note)}
          />
        ) : null}
      </Modal>
    </div>
  )
}

import React, { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { db } from '../lib/db'
import { supabase, backendRecords } from '../lib/backend'
import { hydrate, saveOutcome, classifySaveError } from '../lib/store'
import { storage } from '../lib/storage'
import { useLiveShared } from '../lib/useLive'
import { useGovernance } from './GovernanceProvider'
import { useData } from './DataProvider'
import {
  DEFAULT_POLICIES,
  OP_TRANSITIONS,
  REFERENCE_CURRENCY,
  TRANSITIONS,
  availableActions,
  countsAsPending,
  operationalActions,
  referenceFor,
  reportingAmount,
  resolvePolicy,
  round2,
  transitionById,
  validateEntry,
  validateOperational,
} from './finance'

const FinanceContext = createContext(null)

export const COLLECTIONS = {
  entries: 'financial_entries',
  operational: 'operational_entries',
  budgets: 'budget_lines',
  revisions: 'budget_revisions',
  policies: 'approval_policies',
  settings: 'finance_settings',
}

/**
 * Demo scope for this data centre.
 *
 * These rows are written `public` / `anyone` because the app has no sign-in
 * gate in front of it: a visitor opening the published link must be able to
 * record, review and approve fictional demo records for the workflow to be
 * demonstrable at all. In a tenant deployment these collections belong behind
 * server-enforced row policies and a real identity — that is the next phase and
 * is stated as a limitation in the product, not claimed as done.
 */
const DEMO_WRITE = { visibleTo: 'public', writableBy: 'anyone' }

/**
 * The database function's action names. The screen says "accept" because that
 * is the reviewer's word for it; the function calls the same step "review".
 */
const DB_ACTION = { accept: 'review' }

/**
 * What the database refuses, and the message the screen shows for it. The
 * function refuses by name; mapping it here keeps the reason the person sees
 * truthful instead of a generic write failure.
 */
const DECISION_REFUSAL = {
  NO_SESSION: 'identity',
  SELF_REVIEW_FORBIDDEN: 'own',
  SELF_APPROVAL_FORBIDDEN: 'own',
  REVIEWER_CANNOT_APPROVE: 'own',
  SELF_POST_FORBIDDEN: 'own',
  SELF_REVERSAL_FORBIDDEN: 'own',
  ONLY_AUTHOR_CAN_SUBMIT: 'makerOnly',
  ONLY_AUTHOR_CAN_CANCEL: 'makerOnly',
  REASON_REQUIRED: 'note',
  WRONG_STATE: 'state',
  READ_ONLY_MEMBER: 'perm',
  NOT_MEMBER: 'identity',
  WRONG_TENANT: 'scope',
  ENTRY_NOT_FOUND: 'missing',
  UNKNOWN_ACTION: 'unknown',
  ROLE_CHANGE_REQUIRES_ADMIN: 'roleAdmin',
  UNKNOWN_ROLE: 'roleUnknown',
}

export const DEFAULT_SETTINGS = {
  id: 'main',
  referenceCurrency: REFERENCE_CURRENCY,
  closedThrough: '2025-09',
  evidenceThreshold: 5000,
  defaultTaxRate: 14,
  importMaxRows: 200,
  noteEn: 'Demo configuration',
}

export function FinanceProvider({ children }) {
  const { me, can, logEvent, visibleBranchIds, settings: governanceSettings, users } = useGovernance()
  const { branches, months, latestMonth } = useData()

  // The whole ledger, not the newest few hundred: every total, count and
  // report below reads from this list, and a silent cap made those numbers
  // wrong for anyone whose ledger had grown past it. The list screens page
  // what they render, so a large ledger stays fast without hiding records.
  const entriesQ = useLiveShared(COLLECTIONS.entries, { order: '-createdAt', limit: 0 })
  // Operational records are loaded in full for the same reason as the ledger:
  // they are read as the record of what a branch did, not a sample of it.
  const opsQ = useLiveShared(COLLECTIONS.operational, { order: '-createdAt', limit: 0 })
  const budgetsQ = useLiveShared(COLLECTIONS.budgets, { order: 'period', limit: 400 })
  const revisionsQ = useLiveShared(COLLECTIONS.revisions, { order: '-createdAt', limit: 300 })
  const policiesQ = useLiveShared(COLLECTIONS.policies)
  const settingsQ = useLiveShared(COLLECTIONS.settings)

  const [busy, setBusy] = useState(false)

  const entries = entriesQ.data || []
  const operational = opsQ.data || []
  const budgetLines = budgetsQ.data || []
  const revisions = revisionsQ.data || []
  const policies = (policiesQ.data || []).length ? policiesQ.data : DEFAULT_POLICIES
  const settings = (settingsQ.data || []).find((r) => r.id === 'main') || DEFAULT_SETTINGS

  const refuse = (code, vars) => ({ ok: false, error: { code, vars } })

  const audit = useCallback(
    (action, resourceType, resourceId, detail, outcome = 'success') =>
      logEvent({ action, resourceType, resourceId, detail, outcome }),
    [logEvent],
  )

  const inScope = useCallback(
    (branchId) => {
      if (!visibleBranchIds || !visibleBranchIds.length) return false
      return visibleBranchIds.includes(branchId)
    },
    [visibleBranchIds],
  )

  /**
   * Resolve the location's bilingual name so a record reads correctly in both
   * languages, and fill a missing person snapshot from the roster. A snapshot
   * written at the time of the action always wins — that is the historical
   * record; the roster is only a display fallback for seeded demo rows.
   */
  const named = useCallback(
    (rows) => {
      const people = new Map((users || []).map((u) => [u.id, u]))
      const who = (id) => people.get(id) || null
      return (rows || []).map((e) => {
        const b = (branches || []).find((x) => x.id === e.branchId)
        const maker = e.createdByNameEn || e.createdByNameAr ? null : who(e.createdBy)
        const approver = (a) => {
          if (a.byNameEn || a.byNameAr) return a
          const p = who(a.by)
          if (!p) return a
          return { ...a, byNameEn: p.nameEn || '', byNameAr: p.nameAr || '', byName: p.nameEn || '' }
        }
        const step = (h) => {
          if (h.byNameEn || h.byNameAr) return h
          const p = who(h.by)
          if (!p) return h
          return { ...h, byNameEn: p.nameEn || '', byNameAr: p.nameAr || '', byName: p.nameEn || '' }
        }
        return {
          ...e,
          branchNameEn: (b && b.nameEn) || e.branchNameEn || '',
          branchNameAr: (b && (b.nameAr || b.nameEn)) || e.branchNameAr || e.branchNameEn || '',
          branchName: (b && b.nameEn) || e.branchName || '',
          createdByNameEn: e.createdByNameEn || (maker && maker.nameEn) || '',
          createdByNameAr: e.createdByNameAr || (maker && maker.nameAr) || '',
          createdByName: e.createdByName || (maker && maker.nameEn) || '',
          approvals: (e.approvals || []).map(approver),
          history: (e.history || []).map(step),
        }
      })
    },
    [branches, users],
  )

  /** Entries the acting identity may read: their assigned scope only. */
  const visibleEntries = useMemo(() => {
    if (!visibleBranchIds) return []
    return named(entries.filter((e) => visibleBranchIds.includes(e.branchId)))
  }, [entries, visibleBranchIds, named])

  const visibleOperational = useMemo(
    () => named(operational.filter((e) => (visibleBranchIds || []).includes(e.branchId))),
    [operational, visibleBranchIds, named],
  )

  /** Operational records are not branch-scoped the same way: keep the full set named. */
  const namedOperational = useMemo(() => named(operational), [operational, named])

  const validationContext = useMemo(
    () => ({
      branches,
      visibleBranchIds,
      settings,
      policies,
      entries: visibleEntries,
      budgetLines,
      budgetRevisions: revisions,
      can,
    }),
    [branches, visibleBranchIds, settings, policies, visibleEntries, budgetLines, revisions, can],
  )

  // ── records ──────────────────────────────────────────────

  /**
   * A write is reported as done only when the server confirmed it. The local
   * copy stays, the form keeps its values, and the caller shows the reason.
   */
  const unsaved = useCallback((reason) => ({
    ok: false,
    error: { code: 'notSaved', vars: { reason: reason || 'unknown' } },
  }), [])

  const saveEntry = useCallback(
    async (draft) => {
      const perm = draft.id ? 'financial.enter' : 'financial.enter'
      if (!can(perm)) return refuse('perm', { perm })
      if (!me) return refuse('identity')
      if (!inScope(draft.branchId)) return refuse('scope')
      setBusy(true)
      try {
        // Saving a draft writes the document. The approval state machine is not
        // here: it runs in Postgres through finance_transition from decide(),
        // which is where a transition belongs.
        const now = new Date().toISOString()
        if (draft.id) {
          const existing = entries.find((e) => e.id === draft.id)
          if (!existing) return refuse('missing')
          if (existing.status !== 'draft' && existing.status !== 'returned') return refuse('locked')
          const patch = {
            ...draft,
            reportingAmount: reportingAmount(draft),
            updatedAt: now,
            updatedBy: me.id,
            updatedByNameEn: me.nameEn || '',
            updatedByNameAr: me.nameAr || '',
            version: (existing.version || 1) + 1,
          }
          const outcome = await saveOutcome(db.updateShared(COLLECTIONS.entries, draft.id, patch))
          if (!outcome.ok) return unsaved(outcome.reason)
          await audit('finance.entry_updated', 'financial_entry', draft.id, `draft updated (v${patch.version})`)
          entriesQ.refetch?.()
          return { ok: true, id: draft.id, ref: existing.ref }
        }
        const ref = referenceFor(draft.type, entries)
        // The form decides the id once, so a retry after a failure writes the
        // same document instead of a second one.
        const id = draft.clientId || `fe-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
        const row = {
          ...draft,
          id,
          ref,
          status: 'draft',
          createdBy: me.id,
          createdByNameEn: me.nameEn || '',
          createdByNameAr: me.nameAr || '',
          createdAt: now,
          updatedAt: now,
          version: 1,
          approvals: [],
          history: [{ action: 'draft', by: me.id, byNameEn: me.nameEn || '', byNameAr: me.nameAr || '', at: now }],
          reportingAmount: reportingAmount(draft),
          demo: true,
        }
        const created = await saveOutcome(db.insertShared(COLLECTIONS.entries, row, id, DEMO_WRITE))
        if (!created.ok) return unsaved(created.reason)
        await audit('finance.entry_created', 'financial_entry', id, `${ref} draft recorded`)
        entriesQ.refetch?.()
        return { ok: true, id, ref }
      } catch (err) {
        return unsaved(classifySaveError(err))
      } finally {
        setBusy(false)
      }
    },
    [can, me, inScope, entries, audit, entriesQ, unsaved],
  )

  const saveOperational = useCallback(
    async (draft) => {
      if (!can('operations.enter')) return refuse('perm', { perm: 'operations.enter' })
      if (!me) return refuse('identity')
      if (!inScope(draft.branchId)) return refuse('scope')
      setBusy(true)
      try {
        const now = new Date().toISOString()
        if (draft.id) {
          const existing = operational.find((e) => e.id === draft.id)
          if (!existing) return refuse('missing')
          if (existing.status !== 'draft' && existing.status !== 'returned') return refuse('locked')
          const outcome = await saveOutcome(db.updateShared(COLLECTIONS.operational, draft.id, {
            ...draft,
            updatedAt: now,
            version: (existing.version || 1) + 1,
          }))
          if (!outcome.ok) return unsaved(outcome.reason)
          await audit('finance.operational_updated', 'operational_entry', draft.id, 'draft updated')
          opsQ.refetch?.()
          return { ok: true, id: draft.id, ref: existing.ref }
        }
        const ref = `OPS-${String(operational.length + 1).padStart(4, '0')}`
        const id = `oe-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
        const row = {
          ...draft,
          id,
          ref,
          status: 'draft',
          createdBy: me.id,
          createdByNameEn: me.nameEn || '',
          createdByNameAr: me.nameAr || '',
          createdAt: now,
          updatedAt: now,
          version: 1,
          approvals: [],
          history: [{ action: 'draft', by: me.id, byNameEn: me.nameEn || '', at: now }],
          demo: true,
        }
        const created = await saveOutcome(db.insertShared(COLLECTIONS.operational, row, id, DEMO_WRITE))
        if (!created.ok) return unsaved(created.reason)
        await audit('finance.operational_created', 'operational_entry', id, `${ref} draft recorded`)
        opsQ.refetch?.()
        return { ok: true, id, ref }
      } catch (err) {
        return unsaved(classifySaveError(err))
      } finally {
        setBusy(false)
      }
    },
    [can, me, inScope, operational, audit, opsQ, unsaved],
  )

  // ── workflow ─────────────────────────────────────────────

  /**
   * Every decision goes through the database function.
   *
   * The client used to write the new status itself and let a trigger refuse it,
   * so submit, return, reject, post and reverse all failed while approve — the
   * one action that called the function — worked. The database owns the state
   * machine, the separation-of-duties checks and the history; the screen only
   * asks and then reads back what the server actually wrote.
   */
  const decide = useCallback(
    async (entry, actionId, note) => {
      if (!entry || !me) return refuse('identity')
      const transition = transitionById(actionId)
      if (!transition) return refuse('unknown')
      if (!transition.from.includes(entry.status)) return refuse('state')
      if (!can(transition.perm)) return refuse('perm', { perm: transition.perm })
      if (transition.makerOnly && entry.createdBy !== me.id) return refuse('makerOnly')
      if (transition.notMaker && entry.createdBy === me.id) return refuse('own')
      if (transition.note === 'required' && !String(note || '').trim()) return refuse('note')

      const policy = resolvePolicy(entry.grossAmount, policies)
      if (actionId === 'submit' && !policy) return refuse('policy')
      if (transition.limit && policy && Number(entry.reportingAmount || entry.grossAmount) > Number(policy.approvalLimit)) {
        return refuse('limit', { limit: policy.approvalLimit })
      }

      setBusy(true)
      try {
        const { data: rpcData, error: rpcErr } = await supabase.rpc('finance_transition', {
          p_id: entry.__rid || `financial_entries:${entry.id}`,
          p_action: DB_ACTION[actionId] || actionId,
          p_reason: String(note || '') || null,
        })
        if (rpcErr) {
          const message = String(rpcErr.message || '')
          if (message.startsWith('ATTESTATION_FAILED')) {
            return {
              ok: false,
              error: { code: 'attestationFailed', vars: { checks: message.split(':').slice(1).join(':') } },
            }
          }
          if (message.startsWith('ATTESTATION_ENGINE_ERROR')) {
            return { ok: false, error: { code: 'attestationEngine' } }
          }
          const named = Object.keys(DECISION_REFUSAL).find((k) => message.startsWith(k))
          if (named) return { ok: false, error: { code: DECISION_REFUSAL[named], message } }
          return { ok: false, error: { code: 'write', message } }
        }

        // The database wrote the decision, the history, the attestation and any
        // linked reversal. Reading its rows back is what puts them on screen.
        try {
          hydrate(await backendRecords())
        } catch {
          /* the next sign-in or refetch brings the server's copy */
        }
        await audit(
          `finance.${actionId}`,
          'financial_entry',
          entry.id,
          `${entry.ref}: ${rpcData?.fromStatus || entry.status} → ${rpcData?.status || transition.to}${note ? ` · ${note}` : ''}`,
        )
        entriesQ.refetch?.()
        return {
          ok: true,
          status: rpcData?.status || transition.to,
          attestation: rpcData?.attestationId
            ? { id: rpcData.attestationId, signature: rpcData.signature, checks: rpcData.checks || [] }
            : null,
          partial: Boolean(rpcData?.partial),
          approvalsRecorded: rpcData?.approvalsRecorded,
          approvalsRequired: rpcData?.approvalsRequired,
        }
      } catch (err) {
        return { ok: false, error: { code: 'write', message: err.message } }
      } finally {
        setBusy(false)
      }
    },
    [me, can, policies, audit, entriesQ],
  )

  const actionsFor = useCallback(
    (entry) => availableActions(entry, me, { can, policies }),
    [me, can, policies],
  )

  const operationalActionsFor = useCallback((entry) => operationalActions(entry, me, can), [me, can])

  /** The same maker–checker wall, applied to operational observations. */
  const decideOperational = useCallback(
    async (entry, actionId, note) => {
      if (!entry || !me) return refuse('identity')
      const transition = OP_TRANSITIONS.find((x) => x.id === actionId)
      if (!transition) return refuse('unknown')
      if (!transition.from.includes(entry.status)) return refuse('state')
      if (!can(transition.perm)) return refuse('perm', { perm: transition.perm })
      if (transition.makerOnly && entry.createdBy !== me.id) return refuse('maker')
      if (transition.notMaker && entry.createdBy === me.id) return refuse('own')
      if (transition.note === 'required' && !String(note || '').trim()) return refuse('note')
      setBusy(true)
      try {
        const now = new Date().toISOString()
        const history = [
          ...(entry.history || []),
          { action: actionId, to: transition.to, by: me.id, byNameEn: me.nameEn || '', byNameAr: me.nameAr || '', at: now, note: note || '' },
        ]
        const patch = { status: transition.to, updatedAt: now, history, version: (entry.version || 1) + 1 }
        if (actionId === 'submit') patch.submittedAt = now
        if (actionId === 'approve') {
          patch.approvals = [
            ...(entry.approvals || []),
            { by: me.id, byNameEn: me.nameEn || '', byNameAr: me.nameAr || '', at: now, decision: 'approved' },
          ]
        }
        const moved = await saveOutcome(db.updateShared(COLLECTIONS.operational, entry.id, patch))
        if (!moved.ok) return unsaved(moved.reason)
        await audit(`operations.${actionId}`, 'operational_entry', entry.id, `${entry.ref}: ${entry.status} → ${patch.status}`)
        opsQ.refetch?.()
        return { ok: true, status: patch.status }
      } catch (err) {
        return { ok: false, error: { code: 'write', message: err.message } }
      } finally {
        setBusy(false)
      }
    },
    [me, can, audit, opsQ],
  )

  // ── budgets ──────────────────────────────────────────────

  const saveBudgetLine = useCallback(
    async (line) => {
      if (!can('financial.approve') && !can('configuration.edit')) return refuse('perm', { perm: 'configuration.edit' })
      setBusy(true)
      try {
        const id = line.id || `bl-${line.period}-${line.branchId}-${line.category}`
        const row = {
          ...line,
          id,
          amount: round2(line.amount),
          currency: line.currency || settings.referenceCurrency || REFERENCE_CURRENCY,
          updatedAt: new Date().toISOString(),
          updatedBy: me?.id || '',
          updatedByNameEn: me?.nameEn || '',
        }
        const saved = await saveOutcome(db.insertShared(COLLECTIONS.budgets, row, id, DEMO_WRITE))
        if (!saved.ok) return unsaved(saved.reason)
        await audit('finance.budget_line_saved', 'budget_line', id, `${row.period} ${row.branchId} ${row.category}: ${row.amount}`)
        budgetsQ.refetch?.()
        return { ok: true, id }
      } catch (err) {
        return { ok: false, error: { code: 'write', message: err.message } }
      } finally {
        setBusy(false)
      }
    },
    [can, me, settings, audit, budgetsQ],
  )

  const addRevision = useCallback(
    async ({ budgetLineId, amount, note }) => {
      if (!can('financial.submit')) return refuse('perm', { perm: 'financial.submit' })
      setBusy(true)
      try {
        const id = `br-${Date.now().toString(36)}`
        const saved = await saveOutcome(await db.insertShared(
          COLLECTIONS.revisions,
          {
            id,
            budgetLineId,
            amount: round2(amount),
            note: note || '',
            status: 'pending',
            createdAt: new Date().toISOString(),
            createdBy: me?.id || '',
            createdByNameEn: me?.nameEn || '',
            createdByNameAr: me?.nameAr || '',
          },
          id,
          DEMO_WRITE,
        ))
        if (!saved.ok) return unsaved(saved.reason)
        await audit('finance.budget_revision_requested', 'budget_line', budgetLineId, `${round2(amount)} requested`)
        revisionsQ.refetch?.()
        return { ok: true, id }
      } catch (err) {
        return { ok: false, error: { code: 'write', message: err.message } }
      } finally {
        setBusy(false)
      }
    },
    [can, me, audit, revisionsQ],
  )

  const approveRevision = useCallback(
    async (revision) => {
      if (!can('financial.approve')) return refuse('perm', { perm: 'financial.approve' })
      setBusy(true)
      try {
        const moved = await saveOutcome(db.updateShared(COLLECTIONS.revisions, revision.id, {
          status: 'approved',
          approvedAt: new Date().toISOString(),
          approvedBy: me?.id || '',
        }))
        if (!moved.ok) return unsaved(moved.reason)
        await audit('finance.budget_revision_approved', 'budget_line', revision.budgetLineId, `${revision.amount} approved`)
        revisionsQ.refetch?.()
        return { ok: true }
      } catch (err) {
        return { ok: false, error: { code: 'write', message: err.message } }
      } finally {
        setBusy(false)
      }
    },
    [can, me, audit, revisionsQ],
  )

  const savePolicy = useCallback(
    async (rule) => {
      if (!can('configuration.edit')) return refuse('perm', { perm: 'configuration.edit' })
      setBusy(true)
      try {
        const saved = await saveOutcome(db.insertShared(COLLECTIONS.policies, { ...rule, updatedAt: new Date().toISOString() }, rule.id, DEMO_WRITE))
        if (!saved.ok) return unsaved(saved.reason)
        await audit('finance.policy_updated', 'approval_policy', rule.id, `band ${rule.minAmount}-${rule.maxAmount}, approvals ${rule.approvalsRequired}`)
        policiesQ.refetch?.()
        return { ok: true }
      } catch (err) {
        return { ok: false, error: { code: 'write', message: err.message } }
      } finally {
        setBusy(false)
      }
    },
    [can, audit, policiesQ],
  )

  const saveSettings = useCallback(
    async (patch) => {
      if (!can('configuration.edit')) return refuse('perm', { perm: 'configuration.edit' })
      setBusy(true)
      try {
        const saved = await saveOutcome(db.insertShared(COLLECTIONS.settings, { ...DEFAULT_SETTINGS, ...settings, ...patch, id: 'main' }, 'main', DEMO_WRITE))
        if (!saved.ok) return unsaved(saved.reason)
        await audit('finance.settings_updated', 'finance_settings', 'main', Object.keys(patch).join(', '))
        settingsQ.refetch?.()
        return { ok: true }
      } catch (err) {
        return { ok: false, error: { code: 'write', message: err.message } }
      } finally {
        setBusy(false)
      }
    },
    [can, settings, audit, settingsQ],
  )

  // ── import ───────────────────────────────────────────────

  const importRows = useCallback(
    async (rows) => {
      if (!can('financial.enter')) return refuse('perm', { perm: 'financial.enter' })
      if (!me) return refuse('identity')
      setBusy(true)
      try {
        const now = new Date().toISOString()
        let seq = entries.length
        const written = []
        let failed = 0
        for (const draft of rows) {
          if (!inScope(draft.branchId)) continue
          seq += 1
          const id = `fe-imp-${Date.now().toString(36)}-${seq}`
          const ref = referenceFor(draft.type, [...entries, ...written])
          const row = {
            ...draft,
            id,
            ref,
            status: 'draft',
            source: 'import',
            createdBy: me.id,
            createdByNameEn: me.nameEn || '',
            createdByNameAr: me.nameAr || '',
            createdAt: now,
            updatedAt: now,
            version: 1,
            approvals: [],
            history: [{ action: 'imported', by: me.id, byNameEn: me.nameEn || '', at: now }],
            reportingAmount: reportingAmount(draft),
            demo: true,
          }
          const saved = await saveOutcome(db.insertShared(COLLECTIONS.entries, row, id, DEMO_WRITE))
          if (saved.ok) written.push(row)
          else failed += 1
        }
        await audit('finance.import', 'financial_entry', '', `${written.length} drafts imported, ${failed} refused`)
        entriesQ.refetch?.()
        if (!written.length) return { ok: false, error: { code: 'notSaved', vars: { reason: 'unknown' } } }
        // A partial import is reported as a partial import: the count is what
        // the server accepted, not what the file contained.
        return { ok: true, count: written.length, failed }
      } catch (err) {
        return { ok: false, error: { code: 'write', message: err.message } }
      } finally {
        setBusy(false)
      }
    },
    [can, me, entries, inScope, audit, entriesQ],
  )

  // ── evidence ─────────────────────────────────────────────

  const uploadEvidence = useCallback(async (file) => {
    const { url } = await storage.upload(file, file.name || 'evidence', { private: true })
    return url
  }, [])

  const value = useMemo(
    () => ({
      loading: entriesQ.loading || budgetsQ.loading || policiesQ.loading,
      error: entriesQ.error || budgetsQ.error || policiesQ.error || settingsQ.error,
      refetch: () => {
        entriesQ.refetch?.()
        opsQ.refetch?.()
        budgetsQ.refetch?.()
        revisionsQ.refetch?.()
        policiesQ.refetch?.()
        settingsQ.refetch?.()
      },
      entries,
      visibleEntries,
      visibleBranchIds,
      operational: visibleOperational,
      allOperational: namedOperational,
      budgetLines,
      revisions,
      policies,
      settings,
      branches,
      months,
      latestMonth,
      busy,
      me,
      can,
      inScope,
      validationContext,
      actionsFor,
      operationalActionsFor,
      decideOperational,
      saveEntry,
      saveOperational,
      decide,
      saveBudgetLine,
      addRevision,
      approveRevision,
      savePolicy,
      saveSettings,
      importRows,
      uploadEvidence,
      countsAsPending,
      governanceSettings,
      transitions: TRANSITIONS,
      transitionById,
    }),
    [
      entriesQ.loading, budgetsQ.loading, policiesQ.loading,
      entriesQ.error, budgetsQ.error, policiesQ.error, settingsQ.error,
      entries, visibleEntries, visibleBranchIds, visibleOperational, namedOperational, budgetLines, revisions, policies, settings,
      branches, months, latestMonth, busy, me, can, inScope, validationContext, actionsFor,
      operationalActionsFor, decideOperational,
      saveEntry, saveOperational, decide, saveBudgetLine, addRevision, approveRevision,
      savePolicy, saveSettings, importRows, uploadEvidence, governanceSettings,
      entriesQ.refetch, opsQ.refetch, budgetsQ.refetch, revisionsQ.refetch, policiesQ.refetch, settingsQ.refetch,
    ],
  )

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>
}

export function useFinance() {
  const ctx = useContext(FinanceContext)
  if (!ctx) throw new Error('useFinance must be used inside FinanceProvider')
  return ctx
}

export { validateEntry, validateOperational }

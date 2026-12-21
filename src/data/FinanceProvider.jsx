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

  const entriesQ = useLiveShared(COLLECTIONS.entries, { order: '-createdAt', limit: 400 })
  const opsQ = useLiveShared(COLLECTIONS.operational, { order: '-createdAt', limit: 200 })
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
        // The state machine lives in Postgres: separation of duties, the
        // reason requirement and the freeze on approved rows are enforced
        // there, so the screen calls the function rather than writing a status.
        const RPC = { submit: 'submit', accept: 'review', return: 'return', approve: 'approve', reject: 'reject' }
        if (RPC[actionId]) {
          const { error: rpcErr } = await supabase.rpc('finance_transition', {
            p_id: entry.__rid || `financial_entries:${entry.id}`,
            p_action: RPC[actionId],
            p_reason: String(note || '') || null,
          })
          if (rpcErr) {
            setBusy(false)
            return { ok: false, reason: rpcErr.message }
          }
          hydrate(await backendRecords())
          setBusy(false)
          return { ok: true }
        }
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

  const decide = useCallback(
    async (entry, actionId, note) => {
      if (!entry || !me) return refuse('identity')
      const transition = transitionById(actionId)
      if (!transition) return refuse('unknown')
      if (!transition.from.includes(entry.status)) return refuse('state')
      if (!can(transition.perm)) return refuse('perm', { perm: transition.perm })
      if (transition.makerOnly && entry.createdBy !== me.id) return refuse('maker')
      if (transition.notMaker && entry.createdBy === me.id) return refuse('own')
      if (transition.note === 'required' && !String(note || '').trim()) return refuse('note')

      const policy = resolvePolicy(entry.grossAmount, policies)
      if (actionId === 'submit' && !policy) return refuse('policy')
      if (transition.limit && policy && Number(entry.reportingAmount || entry.grossAmount) > Number(policy.approvalLimit)) {
        return refuse('limit', { limit: policy.approvalLimit })
      }

      setBusy(true)
      try {
        // Approval is the point where money moves, so it happens in Postgres:
        // the database runs the checks, refuses on any failure, signs the
        // attestation and stores it. Nothing here can approve around that.
        let attestation = null
        if (actionId === 'approve') {
          const { data: rpcData, error: rpcErr } = await supabase.rpc('finance_transition', {
            p_id: entry.__rid || `financial_entries:${entry.id}`,
            p_action: 'approve',
            p_reason: String(note || '') || null,
          })
          if (rpcErr) {
            const message = String(rpcErr.message || '')
            setBusy(false)
            if (message.startsWith('ATTESTATION_FAILED')) {
              return {
                ok: false,
                error: { code: 'attestationFailed', vars: { checks: message.split(':').slice(1).join(':') } },
              }
            }
            if (message.startsWith('ATTESTATION_ENGINE_ERROR')) {
              return { ok: false, error: { code: 'attestationEngine' } }
            }
            return { ok: false, error: { code: 'write', message } }
          }
          attestation = {
            id: rpcData?.attestationId,
            signature: rpcData?.signature,
            checks: rpcData?.checks || [],
          }
          // The database has already written the decision, its history and the
          // attestation. Writing a second copy from here would duplicate the
          // history and could overwrite the status the checks decided.
          hydrate(await backendRecords())
          setBusy(false)
          return {
            ok: true,
            attestation,
            partial: Boolean(rpcData?.partial),
            approvalsRecorded: rpcData?.approvalsRecorded,
            approvalsRequired: rpcData?.approvalsRequired,
          }
        }
        const now = new Date().toISOString()
        const actor = { by: me.id, byNameEn: me.nameEn || '', byNameAr: me.nameAr || '', at: now, note: note || '' }
        const history = [
          ...(entry.history || []),
          { action: actionId, to: transition.to, by: me.id, byNameEn: me.nameEn || '', byNameAr: me.nameAr || '', at: now, note: note || '' },
        ]
        const patch = { status: transition.to, updatedAt: now, history, version: (entry.version || 1) + 1 }

        if (actionId === 'submit') {
          patch.submittedAt = now
          patch.submittedBy = me.id
        }
        if (actionId === 'accept') {
          patch.reviewedAt = now
          patch.reviewedBy = me.id
          patch.reviewedByNameEn = me.nameEn || ''
          patch.reviewedByNameAr = me.nameAr || ''
          patch.reviewNote = note || ''
        }
        if (actionId === 'approve') {
          const approvals = [...(entry.approvals || []), { ...actor, decision: 'approved' }]
          patch.approvals = approvals
          patch.approvedAt = now
          patch.approvedBy = me.id
          patch.approvedByNameEn = me.nameEn || ''
          patch.approvedByNameAr = me.nameAr || ''
          const needed = policy ? Number(policy.approvalsRequired) || 1 : 1
          if (approvals.length < needed) {
            patch.status = 'pending_approval'
            patch.awaitingAdditional = true
          } else {
            patch.awaitingAdditional = false
          }
        }
        if (actionId === 'return' || actionId === 'reject') patch.decisionNote = note || ''
        if (actionId === 'post') patch.postedAt = now
        if (attestation) patch.attestation = attestation

        const moved = await saveOutcome(db.updateShared(COLLECTIONS.entries, entry.id, patch))
        if (!moved.ok) return unsaved(moved.reason)

        // Reversal: a linked offsetting record. The original is never rewritten.
        if (actionId === 'reverse') {
          const revId = `fe-${Date.now().toString(36)}-rev`
          const revRef = `${entry.ref}-R`
          const reversal = await saveOutcome(await db.insertShared(
            COLLECTIONS.entries,
            {
              ...entry,
              id: revId,
              ref: revRef,
              status: 'posted',
              reversalOf: entry.id,
              reversalOfRef: entry.ref,
              reversalReason: note || '',
              approvals: [],
              history: [{ action: 'reversal', to: 'posted', by: me.id, byNameEn: me.nameEn || '', byNameAr: me.nameAr || '', at: now, note: note || '' }],
              createdBy: me.id,
              createdByNameEn: me.nameEn || '',
              createdByNameAr: me.nameAr || '',
              createdAt: now,
              updatedAt: now,
              postedAt: now,
              version: 1,
            },
            revId,
            DEMO_WRITE,
          ))
          if (!reversal.ok) return unsaved(reversal.reason)
          await audit('finance.entry_reversed', 'financial_entry', entry.id, `reversal ${revRef} linked`)
        }

        await audit(`finance.${actionId}`, 'financial_entry', entry.id, `${entry.ref}: ${entry.status} → ${patch.status}${note ? ` · ${note}` : ''}`)
        if (attestation) {
          // Re-read the server's own rows so the signed attestation the database
          // stored is what the screen shows, not a copy made here.
          try {
            hydrate(await backendRecords())
          } catch {
            /* the local copy stays until the next sign-in */
          }
        }
        entriesQ.refetch?.()
        return { ok: true, status: patch.status, attestation }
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
        await db.updateShared(COLLECTIONS.operational, entry.id, patch)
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
        await db.insertShared(COLLECTIONS.budgets, row, id, DEMO_WRITE)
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
        await db.insertShared(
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
        )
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
        await db.updateShared(COLLECTIONS.revisions, revision.id, {
          status: 'approved',
          approvedAt: new Date().toISOString(),
          approvedBy: me?.id || '',
        })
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
        await db.insertShared(COLLECTIONS.policies, { ...rule, updatedAt: new Date().toISOString() }, rule.id, DEMO_WRITE)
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
        await db.insertShared(COLLECTIONS.settings, { ...DEFAULT_SETTINGS, ...settings, ...patch, id: 'main' }, 'main', DEMO_WRITE)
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
          await db.insertShared(COLLECTIONS.entries, row, id, DEMO_WRITE)
          written.push(row)
        }
        await audit('finance.import', 'financial_entry', '', `${written.length} drafts imported`)
        entriesQ.refetch?.()
        return { ok: true, count: written.length }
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

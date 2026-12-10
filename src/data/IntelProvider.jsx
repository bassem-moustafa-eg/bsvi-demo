import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { db } from '../lib/db'
import { useLiveShared } from '../lib/useLive'
import { useGovernance } from './GovernanceProvider'
import { useData } from './DataProvider'
import {
  DECISION_COLLECTION,
  DECISION_TRANSITIONS,
  OPPORTUNITY_COLLECTION,
  SCENARIO_COLLECTION,
  decisionActions,
  decisionGaps,
  decisionSummary,
  decisionTransition,
  todayIso,
} from './decision'

const IntelContext = createContext(null)

/**
 * Write scope for the intelligence layer.
 *
 * The app has no sign-in gate in front of it, so decision briefs, opportunity
 * outcomes and saved scenarios are shared demo records — the same model the
 * financial data centre uses. WHO may act (creator vs approver vs manager) is
 * enforced here in the provider against the acting identity and its
 * permissions, not by a database policy. That limitation is stated on screen.
 */
const DEMO_WRITE = { visibleTo: 'public', writableBy: 'anyone' }

/** Two synthetic briefs, fixed ids, so the register is never a blank page. */
const SEED_DECISIONS = [
  {
    id: 'dcs-0001',
    code: 'DCS-0001',
    status: 'proposed',
    priority: 'high',
    scopeType: 'tenant',
    branchId: '',
    titleEn: 'Concentrated contribution in a small set of locations',
    titleAr: 'تركّز المساهمة في عدد محدود من المواقع',
    problemEn:
      'Contribution is concentrated: a small number of locations carry the reported group result, which makes the group margin sensitive to a single location’s month.',
    problemAr:
      'المساهمة مركّزة: عدد محدود من المواقع يحمل نتيجة المجموعة المعلنة، ما يجعل هامش المجموعة حساسًا لشهر موقع واحد.',
    objectiveEn: 'Widen the contribution base without lowering the group margin.',
    objectiveAr: 'توسيع قاعدة المساهمة دون خفض هامش المجموعة.',
    facts: [
      {
        id: 'f1',
        textEn: 'Contribution and margin are reported per location in the demo dataset for the selected period.',
        textAr: 'تُعلن المساهمة والهامش لكل موقع في بيانات العرض للفترة المختارة.',
        source: 'PVM demo dataset · reported monthly',
      },
      {
        id: 'f2',
        textEn: 'Locations below the group margin are identified by the Profit Visibility screen, not assumed here.',
        textAr: 'تُحدَّد المواقع الأدنى من هامش المجموعة في شاشة ربحية المواقع، لا بالافتراض هنا.',
        source: 'Profit Visibility',
      },
    ],
    assumptions: [
      {
        id: 'a1',
        textEn: 'That a location can move toward the group margin with its current cost structure — untested in this demo.',
        textAr: 'أن موقعًا يمكنه الاقتراب من هامش المجموعة بهيكل تكلفته الحالي — غير مُختبر في هذا العرض.',
      },
    ],
    unknowns: [
      {
        id: 'u1',
        textEn: 'Whether the shortfall is driven by pricing, cost, or volume — not separated by the data.',
        textAr: 'هل يقود العجزَ السعرُ أم التكلفة أم الحجم — والبيانات لا تفصل بينها.',
      },
    ],
    options: [
      { id: 'o1', titleEn: 'Targeted cost review in the lowest-margin locations', titleAr: 'مراجعة تكلفة موجّهة في المواقع الأدنى هامشًا', cost: 0, benefit: '', risk: 'medium' },
      { id: 'o2', titleEn: 'Revenue-mix shift in the same locations', titleAr: 'تحويل مزيج الإيراد في المواقع نفسها', cost: 0, benefit: '', risk: 'high' },
    ],
    chosenOptionId: 'o1',
    ownerId: 'u-cfo',
    approverId: 'u-ceo',
    measureEn: 'Number of locations below the group margin',
    measureAr: 'عدد المواقع الأدنى من هامش المجموعة',
    targetValue: 2,
    reviewDate: '2026-12-31',
    createdBy: 'u-cfo',
    createdAt: '2026-11-20T09:00:00.000Z',
    updatedAt: '2026-11-20T09:00:00.000Z',
    demo: true,
    history: [{ action: 'created', by: 'u-cfo', at: '2026-11-20T09:00:00.000Z', note: 'Demo brief' }],
  },
  {
    id: 'dcs-0002',
    code: 'DCS-0002',
    status: 'implementing',
    priority: 'medium',
    scopeType: 'tenant',
    branchId: '',
    titleEn: 'Evidence backlog on entries above the evidence threshold',
    titleAr: 'تراكم الأدلة على القيود فوق حد الأدلة',
    problemEn:
      'A set of submitted entries above the configured evidence threshold have no supporting document, so a reviewer cannot accept them.',
    problemAr:
      'مجموعة من القيود المقدَّمة فوق حد الأدلة المكوَّن بلا مستند مؤيد، فلا يستطيع المراجع قبولها.',
    objectiveEn: 'Clear the backlog so reviewed entries carry their evidence.',
    objectiveAr: 'إنهاء التراكم ليحمل كل قيد مراجَع دليله.',
    facts: [
      {
        id: 'f1',
        textEn: 'The evidence threshold is a configured setting, not a fixed number.',
        textAr: 'حد الأدلة إعداد مكوَّن، وليس رقمًا ثابتًا.',
        source: 'Financial settings',
      },
      {
        id: 'f2',
        textEn: 'Entries missing evidence are listed by the data-quality screen.',
        textAr: 'تُعرض القيود الناقصة الدليل في شاشة جودة البيانات.',
        source: 'Financial & Operational Data Center',
      },
    ],
    assumptions: [
      {
        id: 'a1',
        textEn: 'That the documents exist and were simply not attached — unverified.',
        textAr: 'أن المستندات موجودة ولم تُرفق فقط — غير مثبت.',
      },
    ],
    unknowns: [
      {
        id: 'u1',
        textEn: 'Whether any of the entries is itself incorrect, not merely unevidenced.',
        textAr: 'هل أي من القيود غير صحيح في ذاته لا مجرد غير مسنود.',
      },
    ],
    options: [
      { id: 'o1', titleEn: 'Collect documents location by location', titleAr: 'جمع المستندات موقعًا بموقع', cost: 0, benefit: '', risk: 'low' },
      { id: 'o2', titleEn: 'Return every unevidenced entry to its maker', titleAr: 'إعادة كل قيد بلا دليل إلى مُدخِله', cost: 0, benefit: '', risk: 'medium' },
    ],
    chosenOptionId: 'o1',
    ownerId: 'u-cfo',
    approverId: 'u-ceo',
    measureEn: 'Entries above the evidence threshold without a document',
    measureAr: 'القيود فوق حد الأدلة بلا مستند',
    targetValue: 0,
    actualOutcomeEn: '',
    actualOutcomeAr: '',
    reviewDate: '2026-12-15',
    createdBy: 'u-admin',
    createdAt: '2026-11-12T08:30:00.000Z',
    updatedAt: '2026-11-18T10:15:00.000Z',
    demo: true,
    history: [
      { action: 'created', by: 'u-admin', at: '2026-11-12T08:30:00.000Z', note: 'Demo brief' },
      { action: 'approve', to: 'approved', by: 'u-ceo', at: '2026-11-15T11:00:00.000Z', note: 'Approved for the current period' },
      { action: 'implement', to: 'implementing', by: 'u-cfo', at: '2026-11-18T10:15:00.000Z', note: '' },
    ],
  },
]

export function IntelProvider({ children }) {
  const { me, can, logEvent, users, visibleBranchIds } = useGovernance()
  const { branches } = useData()

  const decisionsQ = useLiveShared(DECISION_COLLECTION, { order: '-createdAt', limit: 300 })
  const oppsQ = useLiveShared(OPPORTUNITY_COLLECTION, { order: '-updatedAt', limit: 400 })
  const scenariosQ = useLiveShared(SCENARIO_COLLECTION, { order: '-createdAt', limit: 200 })

  const seeded = useRef(false)
  const [busy, setBusy] = useState(false)

  const decisions = decisionsQ.data || []
  const opportunityStates = oppsQ.data || []
  const scenarios = scenariosQ.data || []

  useEffect(() => {
    if (decisionsQ.loading || decisionsQ.error || seeded.current || decisions.length) return
    seeded.current = true
    ;(async () => {
      for (const row of SEED_DECISIONS) {
        try {
          await db.upsertShared(DECISION_COLLECTION, row, row.id, DEMO_WRITE)
        } catch {
          /* best-effort seed — the register still works with what exists */
        }
      }
    })()
  }, [decisionsQ.loading, decisionsQ.error, decisions.length])

  const mayView = can('decisions.view') || can('performance.view') || can('decisions.review')
  const mayCreate = can('decisions.create') || can('decisions.assign')
  const mayEdit = can('decisions.edit') || can('decisions.assign')
  const mayApprove = can('decisions.approve')

  const personName = useCallback(
    (id) => {
      const person = (users || []).find((u) => u.id === id)
      return person ? { en: person.nameEn, ar: person.nameAr || person.nameEn } : { en: id || '', ar: id || '' }
    },
    [users],
  )

  const branchName = useCallback(
    (id) => {
      const b = (branches || []).find((x) => x.id === id)
      return b ? { en: b.nameEn, ar: b.nameAr || b.nameEn } : { en: '', ar: '' }
    },
    [branches],
  )

  const visibleDecisions = useMemo(() => {
    if (!me) return []
    const reach = new Set(visibleBranchIds || [])
    return decisions
      .filter((d) => {
        if (!d.branchId) return true
        if (reach.has(d.branchId)) return true
        return d.createdBy === me.id || d.ownerId === me.id || d.approverId === me.id
      })
      .map((d) => ({
        ...d,
        ownerName: personName(d.ownerId),
        approverName: personName(d.approverId),
        branchLabel: branchName(d.branchId),
        gaps: decisionGaps(d),
        actions: decisionActions(d, me, can),
      }))
  }, [decisions, me, visibleBranchIds, personName, branchName, can])

  const summary = useMemo(() => decisionSummary(visibleDecisions), [visibleDecisions])

  const refuse = (code, vars) => ({ ok: false, error: { code, vars } })

  const createDecision = useCallback(
    async (draft) => {
      if (!me) return refuse('identity')
      if (!mayCreate) return refuse('perm', { perm: 'decisions.create' })
      if (!String(draft.titleEn || draft.titleAr || '').trim()) return refuse('missing', { field: 'title' })
      setBusy(true)
      try {
        const now = new Date().toISOString()
        const seq = decisions.length + 1
        const code = `DCS-${String(seq).padStart(4, '0')}`
        const id = `dcs-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
        const row = {
          ...draft,
          id,
          code,
          status: 'draft',
          facts: draft.facts || [],
          options: draft.options || [],
          assumptions: draft.assumptions || [],
          unknowns: draft.unknowns || [],
          createdBy: me.id,
          createdAt: now,
          updatedAt: now,
          demo: true,
          history: [
            { action: 'created', by: me.id, byNameEn: me.nameEn || '', byNameAr: me.nameAr || '', at: now, note: '' },
          ],
        }
        await db.insertShared(DECISION_COLLECTION, row, id, DEMO_WRITE)
        await logEvent({
          action: 'decision.created',
          resourceType: 'decision',
          resourceId: id,
          detail: `${code} ${draft.titleEn || ''}`,
        })
        decisionsQ.refetch?.()
        return { ok: true, id, code }
      } catch (err) {
        return { ok: false, error: { code: 'write', message: err.message } }
      } finally {
        setBusy(false)
      }
    },
    [me, mayCreate, decisions.length, logEvent, decisionsQ],
  )

  const updateDecision = useCallback(
    async (decision, patch) => {
      if (!me) return refuse('identity')
      if (!decision) return refuse('missing')
      if (!mayEdit) return refuse('perm', { perm: 'decisions.edit' })
      if (['closed', 'cancelled', 'rejected'].includes(decision.status)) return refuse('locked')
      setBusy(true)
      try {
        const now = new Date().toISOString()
        await db.updateShared(DECISION_COLLECTION, decision.id, {
          ...patch,
          updatedAt: now,
          history: [
            ...(decision.history || []),
            { action: 'edited', by: me.id, byNameEn: me.nameEn || '', at: now, note: '' },
          ],
        })
        await logEvent({
          action: 'decision.updated',
          resourceType: 'decision',
          resourceId: decision.id,
          detail: `${decision.code} edited`,
        })
        decisionsQ.refetch?.()
        return { ok: true }
      } catch (err) {
        return { ok: false, error: { code: 'write', message: err.message } }
      } finally {
        setBusy(false)
      }
    },
    [me, mayEdit, logEvent, decisionsQ],
  )

  const actOnDecision = useCallback(
    async (decision, actionId, note) => {
      if (!decision || !me) return refuse('identity')
      const tr = decisionTransition(actionId)
      if (!tr) return refuse('unknown')
      if (!tr.from.includes(decision.status)) return refuse('state')
      const allowed = decisionActions(decision, me, can)
      if (!allowed.some((a) => a.id === actionId)) {
        if (tr.notCreator && decision.createdBy === me.id) return refuse('own')
        if (tr.perms && !tr.perms.some((p) => can(p))) return refuse('perm', { perm: tr.perms[0] })
        if (tr.need) return refuse('evidence')
        return refuse('notYours')
      }
      if (tr.note === 'required' && !String(note || '').trim()) return refuse('note')
      setBusy(true)
      try {
        const now = new Date().toISOString()
        const patch = {
          status: tr.to,
          updatedAt: now,
          history: [
            ...(decision.history || []),
            { action: actionId, to: tr.to, by: me.id, byNameEn: me.nameEn || '', byNameAr: me.nameAr || '', at: now, note: note || '' },
          ],
        }
        if (actionId === 'approve') {
          patch.approvedBy = me.id
          patch.approvedAt = now
          patch.approvalNote = note || ''
        }
        if (actionId === 'reject') patch.rejectReason = note || ''
        if (actionId === 'cancel') patch.cancelReason = note || ''
        if (actionId === 'measure') patch.measuredAt = now
        if (actionId === 'close') patch.closedAt = now
        await db.updateShared(DECISION_COLLECTION, decision.id, patch)
        await logEvent({
          action: `decision.${actionId}`,
          resourceType: 'decision',
          resourceId: decision.id,
          detail: `${decision.code}: ${decision.status} → ${tr.to}${note ? ` · ${note}` : ''}`,
        })
        decisionsQ.refetch?.()
        return { ok: true, status: tr.to }
      } catch (err) {
        return { ok: false, error: { code: 'write', message: err.message } }
      } finally {
        setBusy(false)
      }
    },
    [me, can, logEvent, decisionsQ],
  )

  // ── opportunities: outcome state only, the finding itself is derived ──
  const stateFor = useCallback(
    (opId) => opportunityStates.find((row) => row.opId === opId) || null,
    [opportunityStates],
  )

  const setOpportunityState = useCallback(
    async (op, { status, ownerId, note, measuredValue }) => {
      if (!me) return refuse('identity')
      if (!op) return refuse('missing')
      if (!mayCreate) return refuse('perm', { perm: 'decisions.create' })
      if (['accepted', 'actioned', 'measured', 'declined'].includes(status) && !String(note || '').trim()) {
        return refuse('note')
      }
      if (status === 'measured' && !Number.isFinite(+measuredValue)) return refuse('missing', { field: 'value' })
      setBusy(true)
      try {
        const now = new Date().toISOString()
        const existing = stateFor(op.id)
        const row = {
          opId: op.id,
          kind: op.kind,
          branchId: op.branchId || '',
          month: op.month || '',
          status,
          ownerId: ownerId || (existing && existing.ownerId) || '',
          note: note || '',
          estimatedImpact: Number.isFinite(+op.impact) ? +op.impact : null,
          measuredValue: status === 'measured' ? +measuredValue : existing ? existing.measuredValue ?? null : null,
          updatedAt: now,
          updatedBy: me.id,
          history: [
            ...((existing && existing.history) || []),
            { status, by: me.id, byNameEn: me.nameEn || '', at: now, note: note || '' },
          ],
        }
        const id = (existing && existing.id) || `opp-${op.id}`.replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 90)
        if (existing) await db.updateShared(OPPORTUNITY_COLLECTION, existing.id, row)
        else await db.insertShared(OPPORTUNITY_COLLECTION, row, id, DEMO_WRITE)
        await logEvent({
          action: 'opportunity.updated',
          resourceType: 'opportunity',
          resourceId: op.id,
          detail: `${op.id} → ${status}${note ? ` · ${note}` : ''}`,
        })
        oppsQ.refetch?.()
        return { ok: true }
      } catch (err) {
        return { ok: false, error: { code: 'write', message: err.message } }
      } finally {
        setBusy(false)
      }
    },
    [me, mayCreate, stateFor, logEvent, oppsQ],
  )

  // ── scenarios ─────────────────────────────────────────────
  const canSimulate = can('performance.view') || can('performance.detail') || can('financial.view')

  const saveScenario = useCallback(
    async (scenario) => {
      if (!me) return refuse('identity')
      if (!canSimulate) return refuse('perm', { perm: 'performance.view' })
      if (!mayCreate) return refuse('perm', { perm: 'decisions.create' })
      if (!String(scenario.nameEn || scenario.nameAr || '').trim()) return refuse('missing', { field: 'name' })
      setBusy(true)
      try {
        const now = new Date().toISOString()
        const id = `scn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
        const row = {
          ...scenario,
          id,
          createdBy: me.id,
          createdByNameEn: me.nameEn || '',
          createdByNameAr: me.nameAr || '',
          createdAt: now,
          updatedAt: now,
          status: 'saved',
          demo: true,
        }
        await db.insertShared(SCENARIO_COLLECTION, row, id, DEMO_WRITE)
        await logEvent({
          action: 'scenario.saved',
          resourceType: 'scenario',
          resourceId: id,
          detail: `${scenario.nameEn || ''} · ${scenario.scopeLabel || ''} ${scenario.month || ''}`,
        })
        scenariosQ.refetch?.()
        return { ok: true, id }
      } catch (err) {
        return { ok: false, error: { code: 'write', message: err.message } }
      } finally {
        setBusy(false)
      }
    },
    [me, canSimulate, mayCreate, logEvent, scenariosQ],
  )

  const archiveScenario = useCallback(
    async (scenario) => {
      if (!me) return refuse('identity')
      if (!canSimulate) return refuse('perm', { perm: 'performance.view' })
      if (!scenario) return refuse('missing')
      setBusy(true)
      try {
        const now = new Date().toISOString()
        await db.updateShared(SCENARIO_COLLECTION, scenario.id, { status: 'archived', updatedAt: now })
        await logEvent({
          action: 'scenario.archived',
          resourceType: 'scenario',
          resourceId: scenario.id,
          detail: scenario.nameEn || '',
        })
        scenariosQ.refetch?.()
        return { ok: true }
      } catch (err) {
        return { ok: false, error: { code: 'write', message: err.message } }
      } finally {
        setBusy(false)
      }
    },
    [me, canSimulate, logEvent, scenariosQ],
  )

  const value = useMemo(
    () => ({
      loading: decisionsQ.loading || oppsQ.loading,
      error: decisionsQ.error || oppsQ.error || scenariosQ.error,
      refetch: () => {
        decisionsQ.refetch?.()
        oppsQ.refetch?.()
        scenariosQ.refetch?.()
      },
      decisions: visibleDecisions,
      allDecisions: decisions,
      summary,
      mayView,
      mayCreate,
      mayEdit,
      mayApprove,
      busy,
      createDecision,
      updateDecision,
      actOnDecision,
      actionsFor: (decision) => decisionActions(decision, me, can),
      transitions: DECISION_TRANSITIONS,
      opportunityStates,
      stateFor,
      setOpportunityState,
      canSimulate,
      scenarios,
      saveScenario,
      archiveScenario,
      personName,
      branchName,
      today: todayIso,
    }),
    [
      decisionsQ.loading, decisionsQ.error, oppsQ.loading, oppsQ.error, scenariosQ.error,
      decisionsQ.refetch, oppsQ.refetch, scenariosQ.refetch,
      visibleDecisions, decisions, summary, mayView, mayCreate, mayEdit, mayApprove, busy,
      createDecision, updateDecision, actOnDecision, me, can, opportunityStates, stateFor,
      setOpportunityState, canSimulate, scenarios, saveScenario, archiveScenario, personName, branchName,
    ],
  )

  return <IntelContext.Provider value={value}>{children}</IntelContext.Provider>
}

export function useIntel() {
  const ctx = useContext(IntelContext)
  if (!ctx) throw new Error('useIntel must be used inside IntelProvider')
  return ctx
}

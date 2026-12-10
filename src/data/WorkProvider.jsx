import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { db } from '../lib/db'
import { useLiveShared } from '../lib/useLive'
import { useGovernance } from './GovernanceProvider'
import { useFinance } from './FinanceProvider'
import { useMembership } from './MembershipProvider'
import { useData } from './DataProvider'
import {
  OPEN_STATUSES,
  SEED_TASKS,
  TASK_COLLECTION,
  canCreateTask,
  canManageTasks,
  canViewTasks,
  deriveNotifications,
  isOverdue,
  taskActions,
  taskSummary,
  today,
  transitionById,
} from './work'

const WorkContext = createContext(null)

/**
 * Demo write scope for tasks.
 *
 * The app has no sign-in gate in front of it, so tasks are shared, openly
 * writable demo records — the same model the financial data centre uses. The
 * authorisation gate that decides WHO may act (owner vs reviewer vs manager) is
 * enforced here in the provider against the acting identity and its
 * permissions; it is not a database policy. That limitation is stated on the
 * screen, never claimed as server-enforced isolation.
 */
const DEMO_WRITE = { visibleTo: 'public', writableBy: 'anyone' }
const READ_KEY = 'pvm.notif.read'

function readReadMarks() {
  try {
    const raw = localStorage.getItem(READ_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return new Set(Array.isArray(parsed) ? parsed : [])
  } catch {
    return new Set()
  }
}

export function WorkProvider({ children }) {
  const { me, can, logEvent, visibleBranchIds, users } = useGovernance()
  const { visibleEntries } = useFinance()
  const { invitations } = useMembership()
  const { branches } = useData()

  const tasksQ = useLiveShared(TASK_COLLECTION, { order: '-createdAt', limit: 400 })
  const seeded = useRef(false)
  const [busy, setBusy] = useState(false)
  const [readMarks, setReadMarks] = useState(readReadMarks)

  const tasks = tasksQ.data || []

  // Idempotent seed with fixed ids — a second device cannot duplicate the set,
  // and nothing is written unless the load actually succeeded.
  useEffect(() => {
    if (tasksQ.loading || tasksQ.error || seeded.current || tasks.length) return
    seeded.current = true
    ;(async () => {
      const now = new Date().toISOString()
      for (const row of SEED_TASKS) {
        try {
          await db.upsertShared(
            TASK_COLLECTION,
            {
              ...row,
              supportIds: [],
              scopeType: 'tenant',
              scopeId: '',
              branchId: '',
              createdAt: now,
              updatedAt: now,
              createdBy: 'u-admin',
              history: [{ action: 'seeded', by: 'u-admin', at: now, note: 'Demo task created' }],
            },
            row.id,
            DEMO_WRITE,
          )
        } catch {
          /* seeding is best-effort — the screen still works with what exists */
        }
      }
    })()
  }, [tasksQ.loading, tasksQ.error, tasks.length])

  useEffect(() => {
    try {
      localStorage.setItem(READ_KEY, JSON.stringify([...readMarks]))
    } catch {}
  }, [readMarks])

  /** Tasks inside the acting identity's authorised locations (tenant-wide tasks always). */
  const visibleTasks = useMemo(() => {
    if (!me) return []
    const reach = new Set(visibleBranchIds || [])
    return tasks
      .filter((t) => {
        if (!t.branchId) return true
        if (reach.has(t.branchId)) return true
        // the people on the task always see it, whatever its location
        return t.ownerId === me.id || t.reviewerId === me.id || (t.supportIds || []).includes(me.id)
      })
      .map((t) => {
        const owner = (users || []).find((u) => u.id === t.ownerId)
        const reviewer = (users || []).find((u) => u.id === t.reviewerId)
        const b = (branches || []).find((x) => x.id === t.branchId)
        return {
          ...t,
          ownerNameEn: t.ownerNameEn || (owner ? owner.nameEn : ''),
          ownerNameAr: t.ownerNameAr || (owner ? owner.nameAr : ''),
          reviewerNameEn: reviewer ? reviewer.nameEn : '',
          reviewerNameAr: reviewer ? reviewer.nameAr : '',
          branchNameEn: b ? b.nameEn : '',
          branchNameAr: b ? b.nameAr || b.nameEn : '',
          overdue: isOverdue(t),
        }
      })
  }, [tasks, me, users, branches, visibleBranchIds])

  const summary = useMemo(() => taskSummary(visibleTasks, me), [visibleTasks, me])

  const notifications = useMemo(
    () =>
      deriveNotifications({
        tasks: visibleTasks,
        entries: visibleEntries,
        invitations,
        me,
        can,
        branches,
        now: today(),
      }),
    [visibleTasks, visibleEntries, invitations, me, can, branches],
  )

  const unread = useMemo(
    () => notifications.filter((n) => !readMarks.has(n.id)),
    [notifications, readMarks],
  )

  const markRead = useCallback((id) => {
    setReadMarks((prev) => {
      const next = new Set(prev)
      next.add(id)
      return next
    })
  }, [])

  const markAllRead = useCallback(() => {
    setReadMarks((prev) => {
      const next = new Set(prev)
      notifications.forEach((n) => next.add(n.id))
      return next
    })
  }, [notifications])

  const mayView = canViewTasks(can)
  const mayCreate = canCreateTask(can)
  const mayManage = canManageTasks(can)

  const refuse = (code, vars) => ({ ok: false, error: { code, vars } })

  // ── create / edit ─────────────────────────────────────────

  const saveTask = useCallback(
    async (draft) => {
      if (!me) return refuse('identity')
      if (!mayView) return refuse('perm', { perm: 'decisions.view' })
      const isNew = !draft.id
      if (isNew && !mayCreate) return refuse('perm', { perm: 'decisions.create' })
      setBusy(true)
      try {
        const now = new Date().toISOString()
        if (!isNew) {
          const existing = tasks.find((t) => t.id === draft.id)
          if (!existing) return refuse('missing')
          const locked = ['verified', 'closed', 'cancelled'].includes(existing.status)
          const isOwner = existing.ownerId === me.id
          if (locked) return refuse('locked')
          if (!mayManage && !isOwner) return refuse('perm', { perm: 'decisions.assign' })
          // An owner may correct the work description; only a manager may move
          // the owner, reviewer, dates or priority of someone else's task.
          const patch = mayManage
            ? { ...draft, updatedAt: now }
            : {
                titleEn: draft.titleEn,
                titleAr: draft.titleAr,
                descEn: draft.descEn,
                descAr: draft.descAr,
                evidenceEn: draft.evidenceEn,
                evidenceAr: draft.evidenceAr,
                updatedAt: now,
              }
          await db.updateShared(TASK_COLLECTION, draft.id, patch)
          await logEvent({
            action: 'task.updated',
            resourceType: 'task',
            resourceId: draft.id,
            detail: `${existing.code} updated`,
          })
          tasksQ.refetch?.()
          return { ok: true, id: draft.id, code: existing.code }
        }
        const seq = tasks.length + 1
        const code = `TSK-${String(seq).padStart(4, '0')}`
        const id = `tsk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
        const row = {
          ...draft,
          id,
          code,
          status: 'assigned',
          createdBy: me.id,
          createdAt: now,
          updatedAt: now,
          history: [
            { action: 'created', by: me.id, byNameEn: me.nameEn || '', byNameAr: me.nameAr || '', at: now, note: draft.ownerId ? '' : 'unassigned' },
          ],
          demo: true,
        }
        await db.insertShared(TASK_COLLECTION, row, id, DEMO_WRITE)
        await logEvent({
          action: 'task.created',
          resourceType: 'task',
          resourceId: id,
          detail: `${code} ${draft.titleEn || ''} → ${draft.ownerId || 'unassigned'}`,
        })
        tasksQ.refetch?.()
        return { ok: true, id, code }
      } catch (err) {
        return { ok: false, error: { code: 'write', message: err.message } }
      } finally {
        setBusy(false)
      }
    },
    [me, mayView, mayCreate, mayManage, tasks, logEvent, tasksQ],
  )

  const reassign = useCallback(
    async (task, ownerId, note) => {
      if (!me) return refuse('identity')
      if (!mayManage) return refuse('perm', { perm: 'decisions.assign' })
      if (!task) return refuse('missing')
      if (['closed', 'cancelled'].includes(task.status)) return refuse('locked')
      setBusy(true)
      try {
        const now = new Date().toISOString()
        const person = (users || []).find((u) => u.id === ownerId)
        await db.updateShared(TASK_COLLECTION, task.id, {
          ownerId: ownerId || '',
          ownerNameEn: person ? person.nameEn : '',
          ownerNameAr: person ? person.nameAr : '',
          status: 'assigned',
          updatedAt: now,
          history: [
            ...(task.history || []),
            { action: 'reassigned', by: me.id, byNameEn: me.nameEn || '', at: now, note: note || '', to: ownerId || 'unassigned' },
          ],
        })
        await logEvent({
          action: 'task.reassigned',
          resourceType: 'task',
          resourceId: task.id,
          detail: `${task.code} → ${ownerId || 'unassigned'}${note ? ` · ${note}` : ''}`,
        })
        tasksQ.refetch?.()
        return { ok: true }
      } catch (err) {
        return { ok: false, error: { code: 'write', message: err.message } }
      } finally {
        setBusy(false)
      }
    },
    [me, mayManage, users, logEvent, tasksQ],
  )

  const delegate = useCallback(
    async (task, { userId, until, reason }) => {
      if (!me) return refuse('identity')
      if (!can('responsibilities.delegate') && !can('decisions.assign') && !can('responsibilities.assign')) {
        return refuse('perm', { perm: 'decisions.assign' })
      }
      if (!task) return refuse('missing')
      if (!userId) return refuse('missing')
      if (!String(reason || '').trim()) return refuse('note')
      setBusy(true)
      try {
        const now = new Date().toISOString()
        const person = (users || []).find((u) => u.id === userId)
        await db.updateShared(TASK_COLLECTION, task.id, {
          delegateId: userId,
          delegateNameEn: person ? person.nameEn : '',
          delegateNameAr: person ? person.nameAr : '',
          delegateUntil: until || '',
          delegateReason: reason,
          updatedAt: now,
          history: [
            ...(task.history || []),
            { action: 'delegated', by: me.id, byNameEn: me.nameEn || '', at: now, note: `${userId}${until ? ` until ${until}` : ''} · ${reason}` },
          ],
        })
        await logEvent({
          action: 'task.delegated',
          resourceType: 'task',
          resourceId: task.id,
          detail: `${task.code} → ${userId}${until ? ` until ${until}` : ''}`,
        })
        tasksQ.refetch?.()
        return { ok: true }
      } catch (err) {
        return { ok: false, error: { code: 'write', message: err.message } }
      } finally {
        setBusy(false)
      }
    },
    [me, can, users, logEvent, tasksQ],
  )

  // ── lifecycle ─────────────────────────────────────────────

  const applyAction = useCallback(
    async (task, actionId, note) => {
      if (!task || !me) return refuse('identity')
      const tr = transitionById(actionId)
      if (!tr) return refuse('unknown')
      if (!tr.from.includes(task.status)) return refuse('state')
      const allowed = taskActions(task, me, can)
      if (!allowed.some((a) => a.id === actionId)) {
        if (tr.notOwner && task.ownerId === me.id) return refuse('own')
        if (tr.perms && !tr.perms.some((p) => can(p))) return refuse('perm', { perm: tr.perms[0] })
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
            ...(task.history || []),
            { action: actionId, to: tr.to, by: me.id, byNameEn: me.nameEn || '', byNameAr: me.nameAr || '', at: now, note: note || '' },
          ],
        }
        if (actionId === 'submit') patch.submittedAt = now
        if (actionId === 'return') patch.decisionNote = note || ''
        if (actionId === 'verify') {
          patch.verifiedAt = now
          patch.verifiedBy = me.id
          patch.decisionNote = note || ''
        }
        if (actionId === 'close') patch.closedAt = now
        if (actionId === 'cancel') patch.cancelReason = note || ''
        await db.updateShared(TASK_COLLECTION, task.id, patch)
        await logEvent({
          action: `task.${actionId}`,
          resourceType: 'task',
          resourceId: task.id,
          detail: `${task.code}: ${task.status} → ${tr.to}${note ? ` · ${note}` : ''}`,
        })
        tasksQ.refetch?.()
        return { ok: true, status: tr.to }
      } catch (err) {
        return { ok: false, error: { code: 'write', message: err.message } }
      } finally {
        setBusy(false)
      }
    },
    [me, can, logEvent, tasksQ],
  )

  const value = useMemo(
    () => ({
      loading: tasksQ.loading,
      error: tasksQ.error,
      refetch: () => tasksQ.refetch?.(),
      tasks: visibleTasks,
      allTasks: tasks,
      summary,
      notifications,
      unread,
      markRead,
      markAllRead,
      mayView,
      mayCreate,
      mayManage,
      busy,
      saveTask,
      reassign,
      delegate,
      applyAction,
      actionsFor: (task) => taskActions(task, me, can),
      OPEN_STATUSES,
    }),
    [
      tasksQ.loading, tasksQ.error, tasksQ.refetch, visibleTasks, tasks, summary,
      notifications, unread, markRead, markAllRead, mayView, mayCreate, mayManage, busy,
      saveTask, reassign, delegate, applyAction, me, can,
    ],
  )

  return <WorkContext.Provider value={value}>{children}</WorkContext.Provider>
}

export function useWork() {
  const ctx = useContext(WorkContext)
  if (!ctx) throw new Error('useWork must be used inside WorkProvider')
  return ctx
}

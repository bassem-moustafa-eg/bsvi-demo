/**
 * Task & accountability engine — pure logic, no data access, no UI.
 *
 * A task is the executable side of a responsibility: one accountable owner,
 * optional supporting people, a reviewer who must be someone other than the
 * owner, a due date, required evidence and an escalation rule. The lifecycle
 * here mirrors the financial workflow's maker–checker wall: the person who
 * does the work never verifies it.
 */

export const TASK_COLLECTION = 'tasks'

export const TASK_STATUSES = [
  { id: 'assigned', tone: 'info' },
  { id: 'accepted', tone: 'info' },
  { id: 'in_progress', tone: 'teal' },
  { id: 'paused', tone: 'warn' },
  { id: 'submitted', tone: 'info' },
  { id: 'returned', tone: 'warn' },
  { id: 'verified', tone: 'pos' },
  { id: 'closed', tone: 'neutral' },
  { id: 'cancelled', tone: 'neutral' },
]

export const OPEN_STATUSES = ['assigned', 'accepted', 'in_progress', 'paused', 'submitted', 'returned']

export const statusMeta = (id) => TASK_STATUSES.find((s) => s.id === id) || TASK_STATUSES[0]

export const TASK_PRIORITIES = ['high', 'medium', 'low']

const REVIEW_PERMS = ['decisions.review', 'decisions.approve', 'responsibilities.edit']
const MANAGE_PERMS = ['decisions.assign', 'responsibilities.edit', 'responsibilities.assign']

export const TASK_TRANSITIONS = [
  { id: 'accept', from: ['assigned'], to: 'accepted', ownerOnly: true },
  { id: 'start', from: ['accepted', 'returned'], to: 'in_progress', ownerOnly: true },
  { id: 'pause', from: ['in_progress'], to: 'paused', ownerOnly: true, note: 'optional' },
  { id: 'resume', from: ['paused'], to: 'in_progress', ownerOnly: true },
  { id: 'submit', from: ['in_progress'], to: 'submitted', ownerOnly: true, note: 'required' },
  { id: 'return', from: ['submitted'], to: 'returned', notOwner: true, perms: REVIEW_PERMS, note: 'required' },
  { id: 'verify', from: ['submitted'], to: 'verified', notOwner: true, perms: REVIEW_PERMS, note: 'optional' },
  { id: 'close', from: ['verified'], to: 'closed', perms: REVIEW_PERMS, note: 'optional' },
  { id: 'cancel', from: OPEN_STATUSES, to: 'cancelled', perms: MANAGE_PERMS, note: 'required' },
]

export const transitionById = (id) => TASK_TRANSITIONS.find((tr) => tr.id === id) || null

/** Everything the acting person may do with this task right now. */
export function taskActions(task, me, can) {
  if (!task || !me) return []
  const mine = task.ownerId === me.id || (task.supportIds || []).includes(me.id)
  const isOwner = task.ownerId === me.id
  return TASK_TRANSITIONS.filter((tr) => {
    if (!tr.from.includes(task.status)) return false
    if (tr.ownerOnly && !isOwner) return false
    if (tr.notOwner && isOwner) return false
    if (tr.perms && !tr.perms.some((p) => can(p))) return false
    if (!tr.perms && !tr.ownerOnly && !mine) return false
    return true
  })
}

export const canCreateTask = (can) => can('decisions.create') || can('decisions.assign') || can('responsibilities.assign')
export const canManageTasks = (can) => MANAGE_PERMS.some((p) => can(p))
export const canViewTasks = (can) =>
  can('decisions.view') || can('responsibilities.view') || can('governance.view') || can('tasks.view')

export const today = () => new Date().toISOString().slice(0, 10)

export function isOverdue(task, now = today()) {
  if (!task || !task.dueDate) return false
  return OPEN_STATUSES.includes(task.status) && String(task.dueDate) < now
}

export function daysUntil(dateStr, now = today()) {
  if (!dateStr) return null
  const a = new Date(`${now}T00:00:00`).getTime()
  const b = new Date(`${String(dateStr).slice(0, 10)}T00:00:00`).getTime()
  if (Number.isNaN(a) || Number.isNaN(b)) return null
  return Math.round((b - a) / 86400000)
}

export function taskSummary(tasks, me) {
  const list = tasks || []
  const open = list.filter((t) => OPEN_STATUSES.includes(t.status))
  return {
    total: list.length,
    open: open.length,
    mine: open.filter((t) => t.ownerId === (me && me.id)).length,
    awaitingMe: open.filter(
      (t) => t.reviewerId === (me && me.id) && t.status === 'submitted',
    ).length,
    overdue: open.filter((t) => isOverdue(t)).length,
    returned: list.filter((t) => t.status === 'returned').length,
    unassigned: open.filter((t) => !t.ownerId).length,
    verified: list.filter((t) => t.status === 'verified' || t.status === 'closed').length,
  }
}

/**
 * In-app notification feed.
 *
 * Nothing is duplicated into a notification table: every item is derived from
 * the record that actually needs attention, so the feed cannot drift out of
 * sync with the work. Read state is a per-device UI preference.
 */
export function deriveNotifications({ tasks, entries, invitations, me, can, branches, now = today() }) {
  if (!me) return []
  const out = []
  const branchName = (id) => {
    const b = (branches || []).find((x) => x.id === id)
    return b ? b.nameEn : ''
  }
  const push = (item) => out.push(item)

  ;(tasks || []).forEach((task) => {
    const mineTask = task.ownerId === me.id
    const reviewer = task.reviewerId === me.id
    if (mineTask && task.status === 'assigned') {
      push({ id: `task-new-${task.id}`, kind: 'taskAssigned', severity: 'info', at: task.updatedAt || task.createdAt, to: '/tasks', ref: task.code, vars: { title: task.titleEn, code: task.code } })
    }
    if (mineTask && task.status === 'returned') {
      push({ id: `task-returned-${task.id}`, kind: 'taskReturned', severity: 'warn', at: task.updatedAt || task.createdAt, to: '/tasks', ref: task.code, vars: { title: task.titleEn, note: task.decisionNote || '' } })
    }
    if (mineTask && isOverdue(task, now)) {
      push({ id: `task-overdue-${task.id}`, kind: 'taskOverdue', severity: task.priority === 'high' ? 'critical' : 'warn', at: task.dueDate, to: '/tasks', ref: task.code, vars: { title: task.titleEn, due: task.dueDate } })
    }
    if (reviewer && task.status === 'submitted' && task.ownerId !== me.id) {
      push({ id: `task-review-${task.id}`, kind: 'taskReview', severity: 'info', at: task.updatedAt || task.submittedAt, to: '/tasks', ref: task.code, vars: { title: task.titleEn } })
    }
  })

  ;(entries || []).forEach((e) => {
    if (e.status === 'pending_approval' && e.createdBy !== me.id && can('financial.approve')) {
      push({ id: `fin-approve-${e.id}`, kind: 'finApprove', severity: 'warn', at: e.updatedAt || e.createdAt, to: '/finance/approvals', ref: e.ref, vars: { ref: e.ref, branch: branchName(e.branchId) } })
    }
    if (e.status === 'submitted' && e.createdBy !== me.id && can('financial.review')) {
      push({ id: `fin-review-${e.id}`, kind: 'finReview', severity: 'info', at: e.submittedAt || e.createdAt, to: '/finance/review', ref: e.ref, vars: { ref: e.ref, branch: branchName(e.branchId) } })
    }
    if (e.status === 'returned' && e.createdBy === me.id) {
      push({ id: `fin-returned-${e.id}`, kind: 'finReturned', severity: 'warn', at: e.updatedAt || e.createdAt, to: '/finance/submissions', ref: e.ref, vars: { ref: e.ref, note: e.decisionNote || '' } })
    }
  })

  ;(invitations || []).forEach((inv) => {
    if (inv.status === 'awaiting-approval' && can('governance.review')) {
      push({ id: `inv-approve-${inv.id}`, kind: 'invApproval', severity: 'info', at: inv.createdAt, to: '/admin/invitations', ref: inv.email, vars: { email: inv.email } })
    }
    if ((inv.status === 'pending' || inv.status === 'sent') && inv.expiresAt) {
      const left = daysUntil(String(inv.expiresAt).slice(0, 10), now)
      if (left != null && left >= 0 && left <= 3 && can('users.invite')) {
        push({ id: `inv-expiry-${inv.id}`, kind: 'invExpiring', severity: 'warn', at: inv.expiresAt, to: '/admin/invitations', ref: inv.email, vars: { email: inv.email, days: String(left) } })
      }
    }
  })

  return out.sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')))
}

/**
 * Demo tasks. Synthetic, clearly flagged, seeded once with fixed ids so a
 * second device cannot duplicate them. Owners are the seeded demo identities;
 * responsibility codes resolve against the responsibility catalogue when it is
 * present and are shown as plain text when it is not.
 */
export const SEED_TASKS = [
  {
    id: 'tsk-close-oct',
    code: 'TSK-0001',
    titleEn: 'Close October reporting pack',
    titleAr: 'إقفال حزمة تقارير أكتوبر',
    descEn: 'Reconcile the October submissions, attach the reconciliation evidence and confirm the closed period before the pack is issued.',
    descAr: 'مطابقة تقديمات أكتوبر وإرفاق دليل المطابقة وتأكيد إقفال الفترة قبل إصدار الحزمة.',
    responsibilityCode: 'RSP-FIN-01',
    ownerId: 'u-cfo',
    reviewerId: 'u-ceo',
    priority: 'high',
    status: 'in_progress',
    startDate: '2026-11-02',
    dueDate: '2026-11-28',
    evidenceEn: 'Signed reconciliation sheet + closed-period confirmation',
    evidenceAr: 'ورقة مطابقة موقعة + تأكيد إقفال الفترة',
    measureEn: 'Period closed with zero unresolved differences',
    measureAr: 'إقفال الفترة دون فروق غير محلولة',
    escalationEn: 'Unresolved after the due date escalates to the Chief Executive.',
    escalationAr: 'يُصعَّد الأمر إلى الرئيس التنفيذي عند تجاوز تاريخ الاستحقاق.',
    demo: true,
  },
  {
    id: 'tsk-budget-review',
    code: 'TSK-0002',
    titleEn: 'Review Q4 budget revision requests',
    titleAr: 'مراجعة طلبات تعديل موازنة الربع الرابع',
    descEn: 'Assess each pending revision against approved actuals and confirm the funding line before it reaches approval.',
    descAr: 'تقييم كل تعديل معلّق مقابل الفعلي المعتمد وتأكيد بند التمويل قبل الاعتماد.',
    responsibilityCode: 'RSP-FIN-02',
    ownerId: 'u-cfo',
    reviewerId: 'u-ceo',
    priority: 'medium',
    status: 'submitted',
    startDate: '2026-11-05',
    dueDate: '2026-11-24',
    evidenceEn: 'Revision note per cost centre',
    evidenceAr: 'مذكرة تعديل لكل مركز تكلفة',
    measureEn: 'Each revision either funded or rejected with a reason',
    measureAr: 'كل تعديل إما ممول أو مرفوض مع سبب',
    escalationEn: 'Blocked revisions are raised at the monthly finance review.',
    escalationAr: 'تُطرح التعديلات المتعثرة في المراجعة المالية الشهرية.',
    demo: true,
  },
  {
    id: 'tsk-access-review',
    code: 'TSK-0003',
    titleEn: 'Complete the quarterly access review',
    titleAr: 'استكمال مراجعة الوصول الربع سنوية',
    descEn: 'Confirm every active membership against its role and scope, and revoke what no longer matches the person’s job.',
    descAr: 'تأكيد كل عضوية نشطة مقابل دورها ونطاقها، وإلغاء ما لم يعد مطابقًا لوظيفة الشخص.',
    responsibilityCode: 'RSP-GOV-01',
    ownerId: 'u-auditor',
    reviewerId: 'u-admin',
    priority: 'high',
    status: 'assigned',
    startDate: '2026-11-18',
    dueDate: '2026-11-30',
    evidenceEn: 'Access review record per identity',
    evidenceAr: 'سجل مراجعة وصول لكل هوية',
    measureEn: 'No membership left unreviewed',
    measureAr: 'عدم بقاء أي عضوية دون مراجعة',
    escalationEn: 'Unreviewed memberships are flagged on the governance dashboard.',
    escalationAr: 'تظهر العضويات غير المراجَعة على لوحة الحوكمة.',
    demo: true,
  },
  {
    id: 'tsk-data-quality',
    code: 'TSK-0004',
    titleEn: 'Clear the missing-evidence backlog',
    titleAr: 'معالجة تراكم الأدلة الناقصة',
    descEn: 'Contact the locations with entries above the evidence threshold and collect the missing receipts.',
    descAr: 'التواصل مع المواقع ذات القيود فوق حد الأدلة وتحصيل الإيصالات الناقصة.',
    responsibilityCode: 'RSP-DAT-01',
    ownerId: 'u-bm-helio',
    reviewerId: 'u-cfo',
    priority: 'medium',
    status: 'returned',
    startDate: '2026-11-10',
    dueDate: '2026-11-26',
    decisionNote: 'Evidence is attached only for two of the six entries — please attach the remaining four before resubmitting.',
    evidenceEn: 'One receipt per entry above threshold',
    evidenceAr: 'إيصال لكل قيد فوق الحد',
    measureEn: 'Zero entries above threshold without evidence',
    measureAr: 'صفر قيود فوق الحد دون دليل',
    escalationEn: 'Repeated gaps are reported to the finance reviewer.',
    escalationAr: 'تُبلَّغ الفجوات المتكررة للمراجع المالي.',
    demo: true,
  },
  {
    id: 'tsk-location-quality',
    code: 'TSK-0005',
    titleEn: 'Resolve collection-rate decline in the assigned area',
    titleAr: 'معالجة تراجع نسبة التحصيل في المنطقة المسندة',
    descEn: 'Confirm whether the drop is a data gap or a real collections slowdown, then agree the corrective action with the branch.',
    descAr: 'تأكيد ما إذا كان التراجع فجوة بيانات أم تباطؤًا حقيقيًا في التحصيل، ثم الاتفاق على الإجراء التصحيحي مع الفرع.',
    responsibilityCode: 'RSP-OPS-01',
    ownerId: 'u-reg-cairo',
    reviewerId: 'u-coo',
    priority: 'high',
    status: 'in_progress',
    startDate: '2026-11-14',
    dueDate: '2026-12-05',
    evidenceEn: 'Branch confirmation note',
    evidenceAr: 'مذكرة تأكيد من الفرع',
    measureEn: 'Collection rate back above the configured floor',
    measureAr: 'عودة نسبة التحصيل فوق الحد المكوَّن',
    escalationEn: 'Escalates to the Chief Operating Officer at the due date.',
    escalationAr: 'يُصعَّد إلى مدير العمليات في تاريخ الاستحقاق.',
    demo: true,
  },
  {
    id: 'tsk-capex',
    code: 'TSK-0006',
    titleEn: 'Approve the pending technology capital request',
    titleAr: 'اعتماد طلب رأسمالي تقني معلّق',
    descEn: 'Check the request against the capital budget line and confirm whether the spend is committed this period.',
    descAr: 'مطابقة الطلب مع بند الموازنة الرأسمالية وتأكيد ما إذا كان المصروف ملتزمًا في هذه الفترة.',
    responsibilityCode: 'RSP-FIN-04',
    ownerId: '',
    reviewerId: 'u-cfo',
    priority: 'low',
    status: 'assigned',
    startDate: '2026-11-20',
    dueDate: '2026-12-10',
    evidenceEn: 'Supplier quotation + budget line reference',
    evidenceAr: 'عرض سعر المورد + مرجع بند الموازنة',
    measureEn: 'Decision recorded against the capital line',
    measureAr: 'قرار مسجّل على البند الرأسمالي',
    escalationEn: 'Unassigned requests are raised at the finance review.',
    escalationAr: 'تُطرح الطلبات غير المسندة في المراجعة المالية.',
    demo: true,
  },
]

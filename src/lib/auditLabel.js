/** Plain-language names for audit actions, in both languages. Unknown codes are spelled out, never shown raw. */
const LABELS = {
  'guest_link.revoked': ['Guest link revoked', 'إلغاء رابط ضيف'],
  'guest_link.created': ['Guest link created', 'إنشاء رابط ضيف'],
  'access.role_review': ['Role review decided', 'قرار مراجعة دور'],
  'access.review_recorded': ['Access review recorded', 'تسجيل مراجعة وصول'],
  'ai.copilot_answered': ['Analyst question answered', 'إجابة سؤال للمحلل'],
  'ai.brief_generated': ['Decision brief generated', 'إنشاء ملخص قرار'],
  'membership.invite_created': ['Invitation created', 'إنشاء دعوة'],
  'membership.invite': ['Invitation issued', 'إصدار دعوة'],
  'membership.invite_sent': ['Invitation sent', 'إرسال دعوة'],
  'membership.invite_failed': ['Invitation failed to send', 'فشل إرسال دعوة'],
  'membership.invite_revoked': ['Invitation revoked', 'إلغاء دعوة'],
  'membership.revoke': ['Membership revoked', 'سحب عضوية'],
  'membership.policy_updated': ['Access policy updated', 'تحديث سياسة الوصول'],
  'finance.submit': ['Entry submitted', 'تقديم قيد'],
  'finance.review': ['Entry reviewed', 'مراجعة قيد'],
  'finance.approve': ['Entry approved', 'اعتماد قيد'],
  'export.denied': ['Export refused', 'رفض تصدير'],
  'export.generated': ['Export generated', 'إنشاء تصدير'],
  'user.suspended': ['User suspended', 'إيقاف مستخدم'],
  'user.role_assigned': ['Role assigned', 'إسناد دور'],
  'user.invited': ['User invited', 'دعوة مستخدم'],
  'role.created': ['Role created', 'إنشاء دور'],
  'org.unit_updated': ['Organisation unit updated', 'تحديث وحدة تنظيمية'],
  submit: ['Submitted', 'تقديم'],
  review: ['Reviewed', 'مراجعة'],
  approve: ['Approved', 'اعتماد'],
  return: ['Returned', 'إعادة'],
  reject: ['Rejected', 'رفض'],
  'bsvi.move_created': ['BSVI move created', 'إنشاء إجراء BSVI'],
}

export function auditLabel(action, lang) {
  const hit = LABELS[String(action || '')]
  if (hit) return lang === 'ar' ? hit[1] : hit[0]
  const plain = String(action || '').replace(/[._]/g, ' ').trim()
  return lang === 'ar' ? plain : plain.charAt(0).toUpperCase() + plain.slice(1)
}

/** Actions that count as security events: access decisions, refusals, suspensions, guest links and revocations. */
export const isSecurityAction = (a) =>
  /^(access\.|guest_link\.|export\.denied|user\.suspended|membership\.(revoke|invite_revoked)|users\.|roles\.|invitation\.|geography\.|platform\.)/.test(String(a || ''))

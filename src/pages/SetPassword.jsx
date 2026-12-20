import React, { useEffect, useState } from 'react'
import { AlertTriangle, KeyRound } from 'lucide-react'
import { callAdminInvite, supabase } from '../lib/backend'
import { useAuth } from '../auth/AuthProvider'

/**
 * The page an invited person lands on. Supabase has already verified the
 * invitation link and signed them in; here they choose their own password, and
 * nobody else ever sees it. The screen is deliberately outside the workspace:
 * they are signed in but not yet admitted to any company screen.
 */
export default function SetPassword() {
  const { user, signOut } = useAuth()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)
  const [blocked, setBlocked] = useState(null)
  const ar = document.documentElement.dir === 'rtl'

  // Tell the inviter's record that the link was really opened, then that the
  // password was set. This is the only honest source for those two states.
  // The server is the gate, not this page: an invitation that has expired,
  // been revoked or already been accepted is refused there, and the page shows
  // the refusal instead of a password form.
  const mark = async (kind) => {
    const res = await callAdminInvite({ action: 'mark', kind }).catch(() => null)
    const code = String(res?.error || '')
    const text = code === 'INVITE_EXPIRED' ? copy.expired
      : code === 'REVOKED' ? copy.revoked
      : code === 'ALREADY_ACCEPTED' ? copy.accepted
      : code === 'INVITE_NOT_FOUND' ? copy.gone
      : ''
    if (text) {
      setBlocked(text)
      setTimeout(() => signOut?.(), 1200)
    }
    return res
  }

  useEffect(() => {
    // The session can land a moment after the page renders, so this is sent
    // twice: once now and once when the session has had time to arrive. The
    // server ignores a report it cannot attribute to the invitee.
    mark('opened')
    const t = setTimeout(() => mark('opened'), 2500)
    return () => clearTimeout(t)
  }, [])

  const copy = ar
    ? {
        title: 'اختر كلمة السر بتاعتك',
        sub: 'الرابط ده خاص بيك. كلمة السر مش بتتخزن عند حد غيرك.',
        password: 'كلمة السر الجديدة',
        confirm: 'أكد كلمة السر',
        save: 'حفظ والدخول',
        short: 'كلمة السر لازم ١٠ حروف على الأقل.',
        mismatch: 'كلمتين السر مش زي بعض.',
        done: 'تم. بتدخل على مساحة الشغل دلوقتي.',
        failed: 'مش قادر أحفظ كلمة السر. جرّب تاني.',
        expired: 'الدعوة دي انتهت صلاحيتها ومبقاش ليها أي أثر. اطلب دعوة جديدة من مسؤول المؤسسة.',
        revoked: 'الدعوة دي اتلغت. كلّم مسؤول المؤسسة.',
        accepted: 'الدعوة دي اتقبلت قبل كده. سجّل الدخول بكلمة السر بتاعتك.',
        gone: 'مش لاقي الدعوة دي. اطلب دعوة جديدة.',
        who: 'مسجّل بصفة',
      }
    : {
        title: 'Choose your password',
        sub: 'This link belongs to you. Your password is never stored anywhere another person can read it.',
        password: 'New password',
        confirm: 'Confirm password',
        save: 'Save and continue',
        short: 'Use at least 10 characters.',
        mismatch: 'The two passwords do not match.',
        done: 'Done. Opening your workspace.',
        failed: 'The password could not be saved. Try again.',
        expired: 'This invitation has expired and left nothing behind. Ask your tenant administrator for a new one.',
        revoked: 'This invitation was revoked. Ask your tenant administrator.',
        accepted: 'This invitation was already accepted. Sign in with your password.',
        gone: 'This invitation could not be found. Ask for a new one.',
        who: 'Signed in as',
      }

  const submit = async (ev) => {
    ev.preventDefault()
    if (password.length < 10) return setMessage({ tone: 'neg', text: copy.short })
    if (password !== confirm) return setMessage({ tone: 'neg', text: copy.mismatch })
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (error) return setMessage({ tone: 'neg', text: `${copy.failed} ${error.message}` })
    const accepted = await mark('accepted')
    if (accepted?.error) return setMessage({ tone: 'neg', text: copy.expired })
    setMessage({ tone: 'pos', text: copy.done })
    // The invitation token has done its job; drop it from the address bar.
    window.history.replaceState(null, '', `${window.location.pathname}#/`)
    setTimeout(() => window.location.reload(), 900)
  }

  return (
    <div className="grid min-h-[100dvh] place-items-center bg-[var(--bg)] px-4">
      {blocked ? (
        <div className="w-full max-w-md rounded-lg border border-[var(--line)] bg-[var(--surface)] p-6 text-center shadow-sm">
          <AlertTriangle size={18} className="mx-auto text-[var(--warn)]" />
          <p className="mt-2 text-[12px] leading-relaxed text-[var(--ink)]">{blocked}</p>
        </div>
      ) : (
      <form onSubmit={submit} className="w-full max-w-md rounded-lg border border-[var(--line)] bg-[var(--surface)] p-6 shadow-sm">
        <div className="flex items-center gap-2">
          <span className="grid h-9 w-9 place-items-center rounded-md bg-[var(--teal-soft)] text-[#0d7d72]">
            <KeyRound size={16} />
          </span>
          <div>
            <h1 className="text-[15px] font-semibold text-[var(--ink)]">{copy.title}</h1>
            <p className="text-[11px] text-[var(--muted)]">{copy.sub}</p>
          </div>
        </div>

        {user?.email ? (
          <p className="mt-3 rounded-md border border-[var(--line)] bg-[var(--surface-2)] px-3 py-2 text-[11px] text-[var(--muted)]" dir="ltr">
            {copy.who}: {user.email}
          </p>
        ) : null}

        <label className="mt-4 block text-[11px] font-medium text-[var(--ink-soft)]">
          {copy.password}
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            className="mt-1 w-full rounded-md border border-[var(--line-strong)] bg-[var(--surface)] px-3 py-2 text-[12.5px]"
          />
        </label>
        <label className="mt-3 block text-[11px] font-medium text-[var(--ink-soft)]">
          {copy.confirm}
          <input
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="new-password"
            className="mt-1 w-full rounded-md border border-[var(--line-strong)] bg-[var(--surface)] px-3 py-2 text-[12.5px]"
          />
        </label>

        {message ? (
          <p className={`mt-3 text-[11px] ${message.tone === 'neg' ? 'text-[#b91c1c]' : 'text-[#0a7a54]'}`}>{message.text}</p>
        ) : null}

        <button type="submit" disabled={busy} className="btn btn-primary mt-4 w-full !h-9">
          {busy ? '…' : copy.save}
        </button>
        <button type="button" onClick={signOut} className="mt-2 w-full text-[10.5px] text-[var(--muted)] underline">
          {ar ? 'مش أنا؟ اطلع' : 'Not you? Sign out'}
        </button>
      </form>
      )}
    </div>
  )
}

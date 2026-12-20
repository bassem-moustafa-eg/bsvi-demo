import React, { useEffect, useRef, useState } from 'react'
import { AlertCircle, ArrowRight, Eye, EyeOff, Globe, Lock, ShieldCheck } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { useLocale } from '../i18n/LocaleProvider'

function Brand({ t }) {
  return (
    <div className="flex items-center gap-3">
      <div className="grid h-11 w-11 place-items-center rounded-xl bg-teal-400/15 ring-1 ring-teal-300/30">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M4 19V9.5L12 4l8 5.5V19" stroke="#5eead4" strokeWidth="1.7" strokeLinejoin="round" />
          <path d="M8 19v-5.2h8V19" stroke="#5eead4" strokeWidth="1.7" strokeLinejoin="round" />
          <path d="M12 4v5.5" stroke="#5eead4" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      </div>
      <div>
        <div className="text-[15px] font-semibold tracking-tight text-white">PVM</div>
        <div className="text-[11px] text-white/55">{t('app.fullName')}</div>
      </div>
    </div>
  )
}

export default function Login() {
  const { t, lang, setLang, dir } = useLocale()
  const { signIn, signInGuest, guestError } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [guestBusy, setGuestBusy] = useState(false)
  const [error, setError] = useState('')
  const emailRef = useRef(null)

  useEffect(() => { emailRef.current?.focus() }, [])

  async function submit(e) {
    e.preventDefault()
    if (busy) return
    setError('')
    setBusy(true)
    try {
      await signIn(email, password)
    } catch (err) {
      const code = err?.code
      if (code === 'credentials') setError(t('auth.error.credentials'))
      else if (code === 'inactive') setError(t('auth.error.inactive'))
      else if (code === 'unavailable') setError(t('auth.error.unavailable'))
      else setError(t('auth.error.generic'))
      setBusy(false)
    }
  }

  async function enterDemo() {
    if (guestBusy || busy) return
    setError('')
    setGuestBusy(true)
    try {
      await signInGuest()
    } catch (err) {
      setError(err?.code === 'unavailable' ? t('auth.error.unavailable') : t('auth.error.generic'))
      setGuestBusy(false)
    }
  }

  return (
    <div className="min-h-[100dvh] w-full bg-[var(--bg)] lg:grid lg:grid-cols-[1.05fr_1fr]">
      {/* Brand panel */}
      <aside className="relative hidden overflow-hidden bg-[var(--navy)] px-12 py-11 lg:flex lg:flex-col lg:justify-between">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.35]"
          style={{
            backgroundImage:
              'radial-gradient(900px 420px at 18% 8%, rgba(20,184,166,0.22), transparent 62%), radial-gradient(620px 420px at 92% 92%, rgba(34,73,107,0.85), transparent 60%)',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)',
            backgroundSize: '44px 44px',
          }}
        />
        <div className="relative">
          <Brand t={t} />
        </div>

        <div className="relative max-w-[30rem]">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.06] px-3 py-1 text-[11px] font-medium text-teal-200">
            <span className="h-1.5 w-1.5 rounded-full bg-teal-300" />
            {t('org.name')}
          </div>
          <h1 className="text-[34px] font-semibold leading-[1.15] tracking-tight text-white">
            {t('app.tagline')}
          </h1>
          <ul className="mt-8 space-y-3.5">
            {[t('auth.point1'), t('auth.point2'), t('auth.point3')].map((line) => (
              <li key={line} className="flex items-start gap-2.5 text-[13px] leading-relaxed text-white/70">
                <ShieldCheck size={16} className="mt-0.5 shrink-0 text-teal-300" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative text-[11px] text-white/35">{t('auth.footer')}</div>
      </aside>

      {/* Form */}
      <main className="flex min-h-[100dvh] flex-col px-5 py-7 sm:px-10 lg:py-11">
        <div className="flex items-center justify-between lg:justify-end">
          <div className="lg:hidden">
            <div className="flex items-center gap-2.5">
              <div className="grid h-9 w-9 place-items-center rounded-lg bg-[var(--navy)]">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M4 19V9.5L12 4l8 5.5V19" stroke="#5eead4" strokeWidth="1.8" strokeLinejoin="round" />
                  <path d="M8 19v-5.2h8V19" stroke="#5eead4" strokeWidth="1.8" strokeLinejoin="round" />
                </svg>
              </div>
              <div className="text-[13px] font-semibold text-[var(--navy)]">PVM</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3 text-[12px] font-medium text-[var(--ink-soft)] transition hover:border-[var(--line-strong)] hover:text-[var(--ink)]"
            aria-label={t('shell.language')}
          >
            <Globe size={14} />
            {t('auth.langToggle')}
          </button>
        </div>

        <div className="mx-auto flex w-full max-w-[25.5rem] flex-1 flex-col justify-center py-10">
          <div className="kicker mb-2">{t('auth.eyebrow')}</div>
          <h2 className="text-[26px] font-semibold leading-tight tracking-tight text-[var(--navy)]">
            {t('auth.title')}
          </h2>
          <p className="mt-2 text-[13px] leading-relaxed text-[var(--muted)]">{t('auth.sub')}</p>

          <form onSubmit={submit} className="mt-7 space-y-4" noValidate>
            <div>
              <label htmlFor="email" className="mb-1.5 block text-[12px] font-medium text-[var(--ink-soft)]">
                {t('auth.email')}
              </label>
              {guestError && (
                <div className="mb-2 rounded-md border border-[#f3d4d4] bg-[var(--neg-soft)] px-2.5 py-2 text-[11px] text-[#b91c1c]">
                  {guestError}
                </div>
              )}
              <input
                id="email"
                ref={emailRef}
                type="email"
                autoComplete="username"
                inputMode="email"
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input h-11 w-full text-[13.5px]"
                placeholder="name@company.com"
                required
              />
            </div>

            <div>
              <label htmlFor="password" className="mb-1.5 block text-[12px] font-medium text-[var(--ink-soft)]">
                {t('auth.password')}
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={show ? 'text' : 'password'}
                  autoComplete="current-password"
                  dir="ltr"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input h-11 w-full pe-16 text-[13.5px]"
                  placeholder="••••••••••"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShow((s) => !s)}
                  className="absolute inset-y-0 end-1 my-auto inline-flex h-8 items-center gap-1 rounded-md px-2 text-[11.5px] font-medium text-[var(--muted)] hover:bg-[var(--neutral-soft)] hover:text-[var(--ink)]"
                  aria-label={show ? t('auth.hide') : t('auth.show')}
                >
                  {show ? <EyeOff size={14} /> : <Eye size={14} />}
                  <span className="hidden sm:inline">{show ? t('auth.hide') : t('auth.show')}</span>
                </button>
              </div>
            </div>

            {error ? (
              <div role="alert" className="flex items-start gap-2 rounded-lg border border-[rgba(220,38,38,0.22)] bg-[var(--neg-soft)] px-3 py-2.5 text-[12.5px] leading-relaxed text-[#b91c1c]">
                <AlertCircle size={15} className="mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={busy || !email || !password}
              className="mt-1 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[var(--navy)] text-[13.5px] font-semibold text-white transition hover:bg-[var(--navy-2)] disabled:cursor-not-allowed disabled:opacity-55"
            >
              {busy ? (
                <>
                  <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/35 border-t-white" />
                  {t('auth.signingIn')}
                </>
              ) : (
                <>
                  {t('auth.signIn')}
                  <ArrowRight size={15} className={dir === 'rtl' ? 'rotate-180' : undefined} />
                </>
              )}
            </button>
          </form>

          <div className="mt-5 flex items-center gap-3" aria-hidden="true">
            <span className="h-px flex-1 bg-[var(--line)]" />
            <span className="text-[10.5px] font-medium uppercase tracking-wide text-[var(--muted)]">{t('auth.or')}</span>
            <span className="h-px flex-1 bg-[var(--line)]" />
          </div>

          <button
            type="button"
            onClick={enterDemo}
            disabled={guestBusy || busy}
            data-testid="guest-entry"
            className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-[var(--line-strong)] bg-white text-[13.5px] font-semibold text-[var(--navy)] transition hover:border-[var(--teal)] hover:bg-[var(--teal-soft)] disabled:cursor-not-allowed disabled:opacity-55"
          >
            {guestBusy ? (
              <>
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[var(--navy)]/25 border-t-[var(--navy)]" />
                {t('auth.guestOpening')}
              </>
            ) : (
              <>
                <Eye size={15} className="text-teal-600" />
                {t('auth.guest')}
                <ArrowRight size={15} className={dir === 'rtl' ? 'rotate-180' : undefined} />
              </>
            )}
          </button>
          <p className="mt-2 text-[11px] leading-relaxed text-[var(--muted)]">{t('auth.guestNote')}</p>

          <p className="mt-4 text-[11.5px] leading-relaxed text-[var(--muted)]">{t('auth.help')}</p>

          <div className="mt-7 rounded-xl border border-[var(--line)] bg-white p-4">
            <div className="mb-1.5 flex items-center gap-1.5 text-[12px] font-semibold text-[var(--navy)]">
              <Lock size={13} className="text-teal-600" />
              {t('auth.security.title')}
            </div>
            <p className="text-[11.5px] leading-relaxed text-[var(--muted)]">{t('auth.security.body')}</p>
          </div>
        </div>

        <div className="mx-auto w-full max-w-[25.5rem] text-[10.5px] text-[var(--muted)] lg:hidden">
          {t('auth.footer')}
        </div>
      </main>
    </div>
  )
}

import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, BookOpen, Building2, Check, RotateCcw } from 'lucide-react'
import { useLocale } from '../i18n/LocaleProvider'
import { SECTORS, sectorById } from '../data/sectorProfiles'
import { readSectorPref, setSectorPref } from '../lib/sectorPref'
import { setSectorWords } from '../i18n/sectorWords'

/**
 * The entry step: which sector are you working in?
 *
 * It comes before any screen, because the same engine is a different product in
 * each sector: what is looked at first, which screens the work actually needs,
 * and the figures the sector is judged on. Picking one opens a short view of
 * what this sector gains, then the app itself in that sector's order.
 */
export default function ChooseSector({ inline = false, onDone }) {
  const { t, lang, dir } = useLocale()
  const navigate = useNavigate()
  const [chosen, setChosen] = useState(inline ? readSectorPref() : '')
  const [step, setStep] = useState(inline ? 'pick' : 'pick')
  const profile = sectorById(chosen)

  useEffect(() => {
    if (inline) setStep('pick')
  }, [inline])

  const name = (s) => (lang === 'ar' ? s.ar : s.en)
  const other = (s) => (lang === 'ar' ? s.en : s.ar)

  const confirm = () => {
    if (!profile) return
    // The sector's words apply at once, before the app re-renders, so the whole
    // interface switches with the choice instead of on the next reload.
    setSectorWords(profile.words || null)
    setSectorPref(profile.id)
    const first = profile.firstScreens[0] || '/'
    if (onDone) onDone(profile)
    else window.location.hash = `#${first}`
    if (inline) navigate(first)
  }

  const Arrow = dir === 'rtl' ? ArrowLeft : ArrowRight

  return (
    <div className={inline ? 'rise' : 'min-h-[100dvh] w-full bg-[var(--bg)]'}>
      <div className={inline ? '' : 'mx-auto w-full max-w-[860px] px-4 py-6 md:py-10'}>
        {!inline && (
          <div className="mb-6 flex items-center gap-2.5">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--navy)]">
              <Building2 size={18} className="text-teal-300" />
            </div>
            <div>
              <div className="text-[14px] font-semibold text-[var(--navy)]">PVM</div>
              <div className="text-[11px] text-[var(--muted)]">{t('sector.choose.eyebrow')}</div>
            </div>
          </div>
        )}

        {step === 'pick' ? (
          <>
            <h1 className="text-[24px] font-semibold leading-tight tracking-tight text-[var(--navy)] md:text-[30px]">
              {t('sector.choose.title')}
            </h1>
            <p className="mt-2 max-w-[46rem] text-[13px] leading-relaxed text-[var(--muted)]">
              {t('sector.choose.sub')}
            </p>

            <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
              {SECTORS.map((s) => {
                const on = chosen === s.id
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setChosen(s.id)}
                    onDoubleClick={() => {
                      setChosen(s.id)
                      setStep('gain')
                    }}
                    aria-pressed={on}
                    className={`rounded-xl border p-3.5 text-start transition ${
                      on
                        ? 'border-[var(--teal)] bg-[var(--teal-soft)]'
                        : 'border-[var(--line)] bg-[var(--surface)] hover:border-[var(--line-strong)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[14px] font-semibold text-[var(--navy)]">{name(s)}</div>
                        <div className="mt-0.5 text-[11px] text-[var(--muted)]" dir={lang === 'ar' ? 'ltr' : 'rtl'}>
                          {other(s)}
                        </div>
                      </div>
                      {on && <Check size={15} className="mt-0.5 shrink-0 text-[#0d7d72]" />}
                    </div>
                    <p className="mt-2 text-[11.5px] leading-relaxed text-[var(--ink-soft)]">
                      {lang === 'ar' ? s.taglineAr : s.taglineEn}
                    </p>
                  </button>
                )
              })}
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={!profile}
                onClick={() => setStep('gain')}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[var(--navy)] px-5 text-[13.5px] font-semibold text-white transition hover:bg-[var(--navy-2)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {t('sector.choose.next')}
                <Arrow size={15} />
              </button>
              {inline && (
                <button type="button" onClick={() => setStep('gain')} className="text-[12px] text-[var(--muted)] hover:underline">
                  {t('sector.choose.skip')}
                </button>
              )}
              <span className="text-[11px] text-[var(--muted)]">{t('sector.choose.later')}</span>
            </div>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setStep('pick')}
              className="mb-3 inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--muted)] hover:text-[var(--ink)]"
            >
              <RotateCcw size={13} />
              {t('sector.gain.change')}
            </button>

            <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 md:p-5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--teal-600,#0d7d72)]">
                {t('sector.gain.eyebrow')}
              </div>
              <h1 className="mt-1 text-[22px] font-semibold leading-tight tracking-tight text-[var(--navy)] md:text-[27px]">
                {name(profile)}
              </h1>
              <p className="mt-1 text-[12px] text-[var(--muted)]" dir={lang === 'ar' ? 'ltr' : 'rtl'}>
                {other(profile)}
              </p>
              <p className="mt-3 text-[13px] leading-relaxed text-[var(--ink-soft)]">
                {lang === 'ar' ? profile.taglineAr : profile.taglineEn}
              </p>

              <ul className="mt-4 space-y-2">
                {(lang === 'ar' ? profile.gainsAr : profile.gainsEn).map((line) => (
                  <li key={line} className="flex items-start gap-2 text-[12.5px] leading-relaxed text-[var(--ink)]">
                    <Check size={14} className="mt-0.5 shrink-0 text-[#0d7d72]" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-4 border-t border-[var(--line)] pt-3">
                <div className="text-[10.5px] font-semibold uppercase tracking-wide text-[var(--muted)]">
                  {t('sector.gain.kpis')}
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {profile.kpis.map((k) => (
                    <span
                      key={k.en}
                      className="rounded-full border border-[var(--line)] bg-[var(--surface-2)] px-2.5 py-1 text-[11px] text-[var(--ink-soft)]"
                    >
                      {lang === 'ar' ? k.ar : k.en}
                    </span>
                  ))}
                </div>
              </div>

              <p className="mt-4 rounded-md bg-[var(--surface-2)] px-3 py-2 text-[11px] leading-relaxed text-[var(--muted)]">
                {t('sector.gain.scope')}
              </p>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={confirm}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[var(--navy)] px-5 text-[13.5px] font-semibold text-white transition hover:bg-[var(--navy-2)]"
              >
                {t('sector.gain.enter')}
                <Arrow size={15} />
              </button>
              <a
                href="#/sector/playbook"
                onClick={() => {
                  setSectorWords(profile.words || null)
                  setSectorPref(profile.id)
                }}
                className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-[var(--line-strong)] px-4 text-[12.5px] font-medium text-[var(--navy)] transition hover:border-[var(--teal)]"
              >
                <BookOpen size={14} className="text-[#0d7d72]" />
                {t('sector.gain.playbook')}
              </a>
              <span className="text-[11px] text-[var(--muted)]">{t('sector.gain.firstScreens')}</span>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, CornerDownLeft, Sparkles } from 'lucide-react'
import { Card, PageIntro, Badge } from '../components/Ui'
import { useData } from '../data/DataProvider'
import { useLocale } from '../i18n/LocaleProvider'
import { answer, suggestions } from '../lib/insight'
import { db } from '../lib/db'

export default function Copilot() {
  const { t, lang, fmt, pick } = useLocale()
  const { metrics, branches, plans, month } = useData()
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const endRef = useRef(null)
  const inputRef = useRef(null)

  const scopeCount = useMemo(() => new Set(metrics.filter((m) => m.month === month).map((m) => m.branchId)).size, [metrics, month])

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, busy])

  async function ask(text) {
    const question = (text ?? input).trim()
    if (!question || busy) return
    setInput('')
    setMessages((list) => [...list, { role: 'user', text: question }])
    setBusy(true)
    await new Promise((r) => setTimeout(r, 180))
    const res = answer({ question, lang, metrics, branches, month, plans, fmt, t })
    setMessages((list) => [...list, { role: 'assistant', ...res }])
    setBusy(false)
    inputRef.current?.focus()
    try {
      await db.insertShared('copilot_ledger', {
        ts: new Date().toISOString(),
        day: new Date().toISOString().slice(0, 10),
        period: month,
        intent: res.intent,
        outcome: 'answered',
        engine: 'rules-v1',
        questionChars: question.length,
      })
    } catch {
      /* the ledger is an audit convenience, not a blocker */
    }
  }

  return (
    <div className="space-y-4">
      <PageIntro title={t('nav.copilot')} subtitle={t('copilot.rulesNote')}>
        <Badge tone="teal">{t('copilot.rules')}</Badge>
      </PageIntro>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <Card className="flex min-h-[26rem] flex-col overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] px-4 py-3">
            <div className="flex items-center gap-2 text-[12.5px] font-semibold text-[var(--navy)]">
              <Sparkles size={15} className="text-teal-600" />
              {t('copilot.ask')}
            </div>
            <span className="text-[10.5px] text-[var(--muted)]">
              {t('copilot.scopeNote', { n: scopeCount, month: fmt.monthLabel(month) })}
            </span>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
            {messages.length === 0 ? (
              <div className="mx-auto max-w-[34rem] py-6 text-center">
                <div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-xl bg-[var(--teal-soft)] text-teal-700">
                  <Sparkles size={20} />
                </div>
                <p className="text-[12.5px] leading-relaxed text-[var(--muted)]">{t('copilot.intro')}</p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {suggestions.map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => ask(t(key))}
                      className="rounded-full border border-[var(--line)] bg-white px-3 py-1.5 text-[11.5px] font-medium text-[var(--ink-soft)] transition hover:border-[var(--teal)] hover:text-[var(--navy)]"
                    >
                      {t(key)}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {messages.map((m, i) => (
              <div key={i} className={m.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
                <div
                  className={
                    m.role === 'user'
                      ? 'max-w-[85%] rounded-2xl rounded-br-md bg-[var(--navy)] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-white'
                      : 'max-w-[92%] rounded-2xl rounded-bl-md border border-[var(--line)] bg-[var(--surface-2)] px-3.5 py-3'
                  }
                >
                  <p className={m.role === 'user' ? '' : 'text-[12.5px] leading-relaxed text-[var(--ink)]'}>{m.text}</p>
                  {m.facts?.length ? (
                    <dl className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-[var(--line)] pt-2.5">
                      {m.facts.filter((f) => f.k).map((f, k) => (
                        <div key={k} className="min-w-0">
                          <dt className="truncate text-[10px] uppercase tracking-wide text-[var(--muted)]">{f.k}</dt>
                          <dd className="num text-[12px] font-semibold text-[var(--navy)]">{f.v}</dd>
                        </div>
                      ))}
                    </dl>
                  ) : null}
                  {m.to ? (
                    <Link
                      to={m.to}
                      className="mt-2.5 inline-flex items-center gap-1 text-[11.5px] font-semibold text-teal-700 hover:underline"
                    >
                      {t('common.open') !== 'common.open' ? t('common.open') : (lang === 'ar' ? 'افتح الشاشة' : 'Open the screen')}
                      <ArrowUpRight size={12} />
                    </Link>
                  ) : null}
                </div>
              </div>
            ))}

            {busy ? (
              <div className="flex items-center gap-2 text-[11.5px] text-[var(--muted)]">
                <span className="h-3 w-3 animate-spin rounded-full border-2 border-[var(--line-strong)] border-t-teal-500" />
                {t('copilot.thinking')}
              </div>
            ) : null}
            <div ref={endRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault()
              ask()
            }}
            className="border-t border-[var(--line)] bg-white p-3"
          >
            <div className="flex items-end gap-2">
              <textarea
                ref={inputRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    ask()
                  }
                }}
                placeholder={t('copilot.placeholder')}
                className="input min-h-[38px] flex-1 resize-none py-2 text-[12.5px]"
              />
              <button
                type="submit"
                disabled={busy || !input.trim()}
                className="btn btn-primary h-[38px] px-3 disabled:opacity-50"
                aria-label={t('copilot.send')}
              >
                <CornerDownLeft size={14} />
              </button>
            </div>
          </form>
        </Card>

        <div className="space-y-4">
          <Card className="p-4">
            <div className="kicker mb-2">{t('copilot.rules')}</div>
            <p className="text-[11.5px] leading-relaxed text-[var(--muted)]">{t('copilot.rulesNote')}</p>
            <ul className="mt-3 space-y-1.5">
              {suggestions.map((key) => (
                <li key={key}>
                  <button
                    type="button"
                    onClick={() => ask(t(key))}
                    className="w-full rounded-md px-2 py-1.5 text-start text-[11.5px] text-[var(--ink-soft)] transition hover:bg-[var(--neutral-soft)]"
                  >
                    {t(key)}
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  )
}

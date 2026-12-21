import React, { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bot, Copy, CornerDownLeft, Send, Sparkles, X } from 'lucide-react'
import { useLocale } from '../i18n/LocaleProvider'
import { copilotCopy } from '../i18n/copilotCopy'
import { useGovernance } from '../data/GovernanceProvider'
import { useData } from '../data/DataProvider'
import { useCost } from '../data/CostProvider'
import { makeToolDeps, buildTools, scrubbedFacts } from '../data/copilotTools'
import { planQuestion, runPlan, answerOf } from '../data/copilotPlanner'
import { askAnalystStream } from '../lib/backend'
import { useAiSettings } from '../data/copilotSettings'

/**
 * The assistant, on every screen.
 *
 * It answers from the tool registry first — real figures, a named source and an
 * honest data state — and only then asks a model to phrase that answer more
 * naturally. A model that is slow, rate-limited or down changes the wording of
 * nothing: the computed sentence stands, and the reader is never left with a
 * spinner or an invented number.
 */

const CHIPS = [
  ['cp.chip.company', 'cp.q.company'],
  ['cp.chip.best', 'cp.q.best'],
  ['cp.chip.loss', 'cp.q.loss'],
  ['cp.chip.expenses', 'cp.q.expenses'],
  ['cp.chip.month', 'cp.q.month'],
  ['cp.chip.unallocated', 'cp.q.unallocated'],
]

export default function CopilotDock() {
  const { t, lang } = useLocale()
  const { can, superAdmin, visibleBranchIds, me } = useGovernance()
  const { settings: aiSettings, saving: aiSaving, setEnabled: setProviderEnabled } = useAiSettings()
  const { branches, metrics } = useData()
  const cost = useCost()

  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [messages, setMessages] = useState([])
  const listRef = useRef(null)

  const c = (key) => copilotCopy[lang]?.[key] || copilotCopy.en[key] || key

  const mayUse = can('financial.view') || can('financial.enter') || superAdmin
  const mayEditProvider = can('organization.edit') || superAdmin
  const periods = cost.periodsAvailable || []
  const period = periods[periods.length - 1] || ''

  const deps = useMemo(
    () =>
      makeToolDeps({
        branches: branches || [],
        visible: visibleBranchIds || null,
        pnlFor: cost.pnlFor,
        companyFor: cost.companyFor,
        periods,
        entries: cost.entries,
        budgets: cost.budgets,
        runs: cost.runs,
        taxPositions: cost.taxPositions,
        metrics: metrics || [],
      }),
    [branches, visibleBranchIds, cost.pnlFor, cost.companyFor, periods, cost.entries, cost.budgets, cost.runs, cost.taxPositions, metrics],
  )
  const tools = useMemo(() => buildTools(deps), [deps])

  if (!mayUse) return null

  const scroll = () => {
    requestAnimationFrame(() => {
      if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight
    })
  }

  const push = (msg) => setMessages((list) => [...list, msg])

  async function ask(text) {
    const question = String(text || '').trim()
    if (!question || busy) return
    setInput('')
    push({ role: 'user', text: question })
    setBusy(true)
    scroll()

    const plan = runPlan(planQuestion({ question, deps, lang, period }), tools)
    const { text: computed, refusal, result } = answerOf(plan, lang)

    if (refusal) {
      push({ role: 'assistant', text: c(`cp.refuse.${refusal}`), refusal, done: true })
      setBusy(false)
      scroll()
      return
    }

    const meta = result
      ? { period: result.period, source: result.source, state: result.state, refs: result.refs || [] }
      : null
    const fallback = computed

    // The computed sentence is already the answer; the model may only reword it,
    // and only when the company has left the provider switched on.
    let phrased = null
    const providerOn = aiSettings.providerEnabled !== false
    if (!providerOn) {
      push({ role: 'assistant', text: fallback, computed: fallback, meta: { ...meta, providerOff: true }, done: true })
      setBusy(false)
      scroll()
      return
    }
    try {
      const context = [
        `PERIOD: ${result.period}. SOURCE: ${result.source}. DATA STATE: ${result.state}.`,
        'FACTS (the only numbers you may use):',
        JSON.stringify(scrubbedFacts(result.facts)).slice(0, 2200),
        'The tool already answered in these words:',
        result.summaryEn,
      ].join('\n')
      const res = await askAnalystStream({
        question,
        context,
        lang,
        history: messages.filter((m) => m.done).slice(-4).map((m) => ({ role: m.role, content: m.text })),
        silenceMs: 4000,
        firstTokenMs: 9000,
        hardCapMs: 14000,
        onDelta: () => {},
      })
      if (res && res.done && res.text) phrased = String(res.text).trim()
    } catch {
      phrased = null
    }

    push({
      role: 'assistant',
      text: phrased || fallback,
      computed: fallback,
      meta,
      done: true,
    })
    setBusy(false)
    scroll()
  }

  return (
    <>
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={c('cp.title')}
          className="no-print fixed bottom-5 end-5 z-40 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--navy)] text-white shadow-[0_10px_24px_rgba(15,23,42,0.28)] transition hover:bg-[var(--teal)]"
        >
          <Sparkles size={19} />
        </button>
      ) : null}

      {open ? (
        <div className="no-print fixed bottom-4 end-4 z-50 flex w-[min(390px,calc(100vw-2rem))] flex-col overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface)] shadow-[0_18px_48px_rgba(15,23,42,0.24)]">
          <div className="flex items-center gap-2 border-b border-[var(--line)] bg-[var(--surface-2)] px-3 py-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--navy)] text-white">
              <Bot size={15} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[12.5px] font-semibold text-[var(--navy)]">{c('cp.title')}</div>
              <div className="truncate text-[10.5px] text-[var(--muted)]">{c('cp.tagline')}</div>
            </div>
            {mayEditProvider ? (
              <button
                type="button"
                onClick={() => setProviderEnabled(aiSettings.providerEnabled === false, me && me.id)}
                disabled={aiSaving}
                title={c('cp.provider')}
                className={`rounded-md px-1.5 py-1 text-[9.5px] font-semibold uppercase tracking-wide ${
                  aiSettings.providerEnabled === false ? 'bg-[var(--neg)]/10 text-[var(--neg)]' : 'bg-[var(--pos)]/10 text-[#0a7a54]'
                }`}
              >
                {aiSettings.providerEnabled === false ? c('cp.providerOff') : c('cp.providerOn')}
              </button>
            ) : null}
            <button
              type="button"
              className="rounded-md p-1.5 text-[var(--muted)] hover:bg-[var(--surface)]"
              onClick={() => setMessages([])}
              title={c('cp.newChat')}
              aria-label={c('cp.newChat')}
            >
              <CornerDownLeft size={14} />
            </button>
            <button
              type="button"
              className="rounded-md p-1.5 text-[var(--muted)] hover:bg-[var(--surface)]"
              onClick={() => setOpen(false)}
              title={c('cp.close')}
              aria-label={c('cp.close')}
            >
              <X size={15} />
            </button>
          </div>

          <div ref={listRef} className="max-h-[52vh] min-h-[160px] overflow-y-auto px-3 py-3">
            {!messages.length ? (
              <p className="text-[12px] leading-relaxed text-[var(--muted)]">{c('cp.intro')}</p>
            ) : null}

            {messages.map((m, i) => (
              <div key={i} className={m.role === 'user' ? 'mt-2 flex justify-end' : 'mt-2'}>
                <div
                  className={
                    m.role === 'user'
                      ? 'max-w-[85%] rounded-lg bg-[var(--navy)] px-2.5 py-1.5 text-[12px] text-white'
                      : 'max-w-full rounded-lg bg-[var(--surface-2)] px-2.5 py-2 text-[12px] leading-relaxed text-[var(--ink)]'
                  }
                >
                  <div className="whitespace-pre-wrap">{m.text}</div>
                  {m.role === 'assistant' && m.meta ? (
                    <div className="mt-2 border-t border-[var(--line)] pt-1.5 text-[10.5px] text-[var(--muted)]">
                      <div>
                        {c('cp.period')}: <span className="num">{m.meta.period || '—'}</span> · {c('cp.state')}:{' '}
                        {c(`cp.state.${m.meta.state || 'complete'}`)}
                      </div>
                      <div>
                        {c('cp.source')}: {m.meta.source}
                      </div>
                      {m.meta.providerOff ? <div className="mt-0.5 text-[10px] text-[var(--warn)]">{c('cp.providerOffNote')}</div> : null}
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        {m.meta.refs.map((r) => (
                          <Link key={r.href} to={r.href} className="text-[var(--teal)] hover:underline" onClick={() => setOpen(false)}>
                            {lang === 'ar' ? r.labelAr : r.labelEn}
                          </Link>
                        ))}
                        <button
                          type="button"
                          className="inline-flex items-center gap-1 text-[var(--muted)] hover:text-[var(--ink)]"
                          onClick={() => {
                            try {
                              navigator.clipboard.writeText(m.text)
                            } catch {
                              /* the reader can still select the text */
                            }
                          }}
                        >
                          <Copy size={11} /> {c('cp.copy')}
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            ))}

            {busy ? <div className="mt-2 text-[11.5px] text-[var(--muted)]">{c('cp.thinking')}</div> : null}
          </div>

          {!messages.length ? (
            <div className="flex flex-wrap gap-1.5 px-3 pb-2">
              {CHIPS.map(([label, question]) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => ask(c(question))}
                  className="rounded-full border border-[var(--line)] px-2 py-1 text-[10.5px] text-[var(--ink-soft)] hover:border-[var(--teal)] hover:text-[var(--teal)]"
                >
                  {c(label)}
                </button>
              ))}
            </div>
          ) : null}

          <div className="flex items-end gap-2 border-t border-[var(--line)] px-2.5 py-2">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  ask(input)
                }
              }}
              rows={1}
              placeholder={c('cp.placeholder')}
              className="max-h-24 min-h-[34px] flex-1 resize-none rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-1.5 text-[12px] text-[var(--ink)]"
            />
            <button
              type="button"
              onClick={() => ask(input)}
              disabled={busy || !input.trim()}
              className="btn btn-primary h-8 px-2.5 text-[11.5px]"
              aria-label={c('cp.send')}
            >
              <Send size={13} />
            </button>
          </div>
          <p className="px-3 pb-2 text-[10px] text-[var(--muted)]">{c('cp.foot')}</p>
        </div>
      ) : null}
    </>
  )
}

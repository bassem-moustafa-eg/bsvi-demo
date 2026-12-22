import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, CornerDownLeft, Sparkles } from 'lucide-react'
import { Card, PageIntro, Badge } from '../components/Ui'
import { useData } from '../data/DataProvider'
import { useLocale } from '../i18n/LocaleProvider'
import { answer, suggestions } from '../lib/insight'
import { useSector, useTerm } from '../data/SectorProvider'
import { askAnalystStream } from '../lib/backend'
import { useAuth } from '../auth/AuthProvider'
import { useMonthSource, comparable } from '../data/monthSource'
import { db } from '../lib/db'
import { computeAnswer, makeFigures } from '../lib/computeAnswer'


const ACTION_ROUTES = {
  branchHealth: '/branch-health',
  performance: '/performance',
  cost: '/cost',
  earlyWarning: '/early-warning',
  rollup: '/finance/rollup',
  forecast: '/forecast',
  actions: '/action-plans',
}

/** The answer arrives as three labelled lines; anything else is shown as it came. */
function parseAnswer(raw) {
  const text = String(raw || '')
  const grab = (key) => {
    const m = text.match(new RegExp(key + ':\\s*([\\s\\S]*?)(?=\\n(?:HEADLINE|WHY|ACTION):|$)', 'i'))
    return m ? m[1].trim().replace(/\\s+/g, ' ') : ''
  }
  const headline = grab('HEADLINE')
  const why = grab('WHY')
  const actionId = (text.match(/ACTION:\s*([a-zA-Z]+)/) || [])[1] || ''
  if (!headline) return { ok: false, text }
  return { ok: true, headline, why, actionId, route: ACTION_ROUTES[actionId] || null }
}

/** Rows the answer is about: the branches it names, else the three weakest margins. */
function answerRows(packet, headline, why) {
  const rows = (packet && packet.currentPeriod) || []
  const hay = `${headline} ${why}`.toLowerCase()
  const named = rows.filter((r) => hay.includes(String(r.branch || '').toLowerCase()))
  if (named.length) return named.slice(0, 4)
  return [...rows].sort((a, b) => (a.marginPct ?? 0) - (b.marginPct ?? 0)).slice(0, 3)
}

/** The record the answer was read from: branch, month and which kind of row.
   A count is not a citation, so this names the rows themselves. */
function computedSource(rows, t, fmt) {
  const list = (rows || []).slice(0, 3)
  if (!list.length) return ''
  const cited = list.map((r) => {
    const kind = r.source === 'approved entries' ? t('copilot.citeEntries') : t('copilot.citeImported')
    const when = r.month ? (fmt && fmt.monthLabel ? fmt.monthLabel(r.month) : r.month) : ''
    return [r.branch, when, kind].filter(Boolean).join(' · ')
  })
  return `${t('copilot.source')}: ${cited.join(' · ')}`
}

function money(v) {
  return Number.isFinite(+v) ? `EGP ${Math.round(+v).toLocaleString('en-US')}` : '—'
}

/** Local clock time for the daily reset, in the reader's language. */
function quotaClock(iso, lang) {
  if (!iso) return ''
  try {
    return new Date(iso).toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-GB', { hour: '2-digit', minute: '2-digit' })
  } catch {
    return ''
  }
}

export default function Copilot() {
  const { t, lang, fmt, pick } = useLocale()
  const { user } = useAuth()
  const { metrics, branches, plans, month } = useData()
  const { rowsFor } = useMonthSource()
  const figs = makeFigures(fmt, lang)
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  // Today's allowance for this account, as the server counted it.
  const [quota, setQuota] = useState(null)
  const endRef = useRef(null)
  const inputRef = useRef(null)

  const { sector, metrics: sectorMetrics } = useSector()
  const branchWord = useTerm('branches', t('sec.branchWord'))
  const financeSector = !sector || sector.id === 'microfinance'
  const sectorTerm = useMemo(() => {
    const list = (sectorMetrics || []).filter((m) => m && m.id !== 'profit' && m.id !== 'revenue')
    const m = list.find((x) => x.dimension === 'F') || list[0]
    return m ? pick(m, 'name') : ''
  }, [sectorMetrics, pick])
  const suggestTexts = useMemo(() => {
    const base = suggestions.map((k) => t(k))
    if (financeSector) return base
    const one = branchWord.replace(/s$/i, '')
    if (sectorTerm) {
      base[1] = lang === 'ar' ? `كيف تحرّك ${sectorTerm}؟` : `How did ${sectorTerm.toLowerCase()} move?`
    }
    base[0] = lang === 'ar' ? `أي ${one} عنده أضعف هامش؟` : `Which ${one.toLowerCase()} has the weakest margin?`
    return base
  }, [financeSector, sectorTerm, branchWord, lang, t])
  // Three questions built from this month's own rows, so the empty state is about his data.
  const sampleQuestions = useMemo(() => {
    const rows = (rowsFor(month) || []).filter((r) => Number.isFinite(+r.margin))
    if (!rows.length) return suggestTexts
    const name = (r) => (lang === 'ar' ? r.nameAr : r.nameEn) || r.id
    const pct = (n) => `${(+n).toFixed(1)}%`
    const weakest = [...rows].sort((a, b) => a.margin - b.margin)[0]
    const richest = [...rows].sort((a, b) => (b.profit ?? 0) - (a.profit ?? 0))[0]
    const withCollection = rows.filter((r) => Number.isFinite(+r.collectionRate))
    const worstCollection = withCollection.sort((a, b) => a.collectionRate - b.collectionRate)[0]
    const out = [
      lang === 'ar'
        ? `ليه هامش ${name(weakest)} ${pct(weakest.margin)}؟`
        : `Why is ${name(weakest)}'s margin ${pct(weakest.margin)}?`,
      lang === 'ar'
        ? `إيه اللي خلى ${name(richest)} أعلى فرع في الربح؟`
        : `What makes ${name(richest)} the highest-profit branch?`,
    ]
    if (worstCollection) {
      out.push(
        lang === 'ar'
          ? `ليه التحصيل في ${name(worstCollection)} ${pct(worstCollection.collectionRate)}؟`
          : `Why is collection ${pct(worstCollection.collectionRate)} in ${name(worstCollection)}?`,
      )
    }
    return out
  }, [rowsFor, month, lang, suggestTexts])

  const introText = useMemo(() => {
    if (financeSector) return t('copilot.intro')
    const one = branchWord.replace(/s$/i, '')
    return lang === 'ar'
      ? `اسأل عن الربح والهامش والتكلفة${sectorTerm ? ` و${sectorTerm}` : ''} أو ${one} معيّن. الإجابات بتستخدم الشهر المختار فوق و${branchWord} في نطاقك.`
      : `Ask about profit, margin, cost${sectorTerm ? `, ${sectorTerm.toLowerCase()}` : ''} or a specific ${one.toLowerCase()}. Answers use the month selected in the header and the ${branchWord.toLowerCase()} in your scope.`
  }, [financeSector, sectorTerm, branchWord, lang, t])
  const scopeCount = useMemo(() => new Set(metrics.filter((m) => m.month === month).map((m) => m.branchId)).size, [metrics, month])

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, busy])

  /**
   * The packet the model may reason over. It carries the same month-source
   * figures the screens show — approved entries first, imported history marked
   * as such — so the assistant cannot state a number no screen agrees with.
   */
  function buildPacket() {
    const round = (n) => (typeof n === 'number' ? Math.round(n * 100) / 100 : n)
    const months = [...new Set(metrics.map((m) => m.month))].sort()
    const prevMonth = months[months.indexOf(month) - 1] || null
    const currentRows = rowsFor(month)
    const cmp = comparable(currentRows, prevMonth ? rowsFor(prevMonth) : [])
    const byId = new Map(branches.map((b) => [b.id, b]))
    const name = (id) => {
      const b = byId.get(id)
      return b ? (lang === 'ar' ? b.nameAr : b.nameEn) : id
    }
    const shape = (m, period) => ({
      branch: name(m.id),
      branchId: m.id,
      month: period,
      source: m.source === 'entries' ? 'approved entries' : 'imported history',
      revenue: round(m.revenue),
      directCost: round(m.directCost),
      opex: round(m.opex),
      profit: round(m.profit),
      marginPct: round(m.margin),
      par30Pct: round(m.par30 ?? m.metricAvg?.par30),
      collectionRatePct: round(m.collectionRate ?? m.metricAvg?.collectionRate),
      portfolio: round(m.portfolio ?? m.metricAvg?.portfolio),
      clients: m.clients ?? m.metricAvg?.clients,
    })
    return {
      org: 'Demonstration Company',
      period: month,
      previousPeriod: prevMonth,
      viewerScope: lang === 'ar' ? user?.scopeLabelAr : user?.scopeLabelEn,
      viewerRole: lang === 'ar' ? user?.jobTitleAr : user?.jobTitleEn,
      currency: 'EGP',
      note: 'Only rows this viewer is allowed to see are included. Nothing outside this packet exists for you. Figures are computed by the app: quote them as they appear, never recompute.',
      branches: currentRows.map((b) => ({ id: b.id, name: lang === 'ar' ? b.nameAr : b.nameEn, governorate: lang === 'ar' ? b.govAr : b.govEn })),
      currentPeriod: currentRows.map((r) => shape(r, month)),
      previousPeriodRows: cmp.prevRows.map((r) => shape(r, prevMonth)),
      notComparable: currentRows.filter((r) => !cmp.rows.some((k) => k.id === r.id)).map((r) => name(r.id)),
      actionPlans: plans.slice(0, 40).map((p) => ({
        id: p.id,
        title: p.titleEn || p.title || p.titleAr,
        branch: p.branchId ? name(p.branchId) : 'organisation',
        status: p.status,
        owner: p.ownerName || null,
        dueDate: p.dueDate || null,
      })),
    }
  }

  async function ask(text) {
    const question = (text ?? input).trim()
    if (!question || busy) return
    setInput('')
    const history = messages.filter((m) => !m.streaming).map((m) => ({ role: m.role, content: m.text }))
    setMessages((list) => [...list, { role: 'user', text: question }, { role: 'assistant', text: '', streaming: true }])
    setBusy(true)
    let outcome = 'answered'
    let engine = 'model'
    const setLast = (patch) =>
      setMessages((list) => {
        const copy = [...list]
        for (let i = copy.length - 1; i >= 0; i -= 1) {
          if (copy[i].streaming || copy[i].pending) {
            copy[i] = { ...copy[i], ...patch }
            break
          }
        }
        return copy
      })
    try {
      const packet = buildPacket()
      // What the model is allowed to see: the computed sentence and its figures,
      // never the company packet. It rewords; it does not calculate.
      const pre = computeAnswer({ question, packet, lang, fmt })
      const reword = pre
        ? {
            question,
            answer: pre.headline,
            figures: (pre.rows || [])
              .slice(0, 3)
              .map((r) => `${r.branch}: revenue ${fmt.money(r.revenue)}, profit ${fmt.money(r.profit)}, margin ${fmt.pct(r.marginPct)}`)
              .join('; '),
            period: fmt.monthLabel(String(packet?.period || '')),
            source: computedSource(pre.rows, t, fmt),
            state: t('copilot.scopeNote', {
              n: (packet?.currentPeriod || []).length,
              total: (packet?.branches || []).length,
              month: fmt.monthLabel(String(packet?.period || '')),
            }),
          }
        : undefined
      const res = await askAnalystStream({
        question,
        context: packet,
        lang,
        history,
        reword,
        // A reader must never watch a spinner: 5s of silence puts the computed
        // answer up, 22s without a first token gives up, 40s caps the whole
        // answer. The first token is slow because the packet is large and the
        // preferred model reasons before it writes; 12s cut it off every time.
        silenceMs: 5000,
        firstTokenMs: 22000,
        hardCapMs: 40000,
        onMeta: (q) => setQuota(q),
        onDelta: (_delta, full) => setLast({ text: full, pending: true, structured: null }),
        onSilence: () => {
          const early = computeAnswer({ question, packet, lang, fmt })
          if (early) {
            setLast({ text: early.headline, intent: 'computed', structured: { ...early, provisional: false, sourceLine: computedSource(early.rows, t, fmt) } })
          }
        },
      })
      if (res.done) {
        engine = res.done.model || 'model'
        setQuota(res.done.quota || null)
        const parsed = parseAnswer(res.text)
        let structured = parsed.ok
          ? {
              headline: parsed.headline,
              why: parsed.why,
              actionId: parsed.actionId,
              route: parsed.route,
              rows: answerRows(packet, parsed.headline, parsed.why),
              sourceLine: '',
            }
          : null
        if (structured) structured.sourceLine = computedSource(structured.rows, t, fmt)
        // The model rewords the answer; it does not replace the evidence. When
        // it returns prose, the table, the period, the source and the data state
        // still come from the computed answer, so nothing a reader checks by
        // disappears because the wording changed.
        if (!structured && pre) {
          structured = {
            kind: 'evidence',
            rows: pre.rows || [],
            sourceLine: computedSource(pre.rows, t, fmt),
            period: fmt.monthLabel(String(packet?.period || '')),
            state: t('copilot.scopeNote', {
              n: (packet?.currentPeriod || []).length,
              total: (packet?.branches || []).length,
              month: fmt.monthLabel(String(packet?.period || '')),
            }),
          }
        }
        setLast({ text: res.text, streaming: false, pending: false, intent: 'ai', engine: res.done.model, structured })
      } else {
        outcome = res.failure?.code === 'quota_exhausted' ? 'rate_limited' : 'unavailable'
        if (res.failure?.quota) setQuota(res.failure.quota)
        // The model did not answer. Answer from the numbers instead: the same
        // packet, the same figures, and a label that says so.
        const computed = res.failure?.code === 'quota_exhausted'
          ? null
          : computeAnswer({ question, packet, lang, fmt })
        if (computed) {
          outcome = 'computed'
          engine = 'computed'
          setLast({
            text: computed.headline,
            streaming: false,
            pending: false,
            intent: 'computed',
            structured: { ...computed, provisional: false, sourceLine: computedSource(computed.rows, t, fmt) },
          })
        } else {
          setLast({
            text: res.text ? `${res.text}\n\n${t('copilot.stopped')}` : t('copilot.notCovered'),
            streaming: false,
            pending: false,
            intent: 'unavailable',
          })
        }
      }
    } catch (e) {
      const limited = e?.status === 429
      outcome = limited ? 'rate_limited' : 'unavailable'
      if (e?.quota) setQuota(e.quota)
      const computed = limited ? null : computeAnswer({ question, packet: buildPacket(), lang, fmt })
      if (computed) {
        outcome = 'computed'
        engine = 'computed'
        setMessages((list) => [
          ...list.filter((m) => !m.streaming && !m.pending),
          {
            role: 'assistant',
            text: computed.headline,
            intent: 'computed',
            structured: { ...computed, provisional: false, sourceLine: computedSource(computed.rows, t, fmt) },
          },
        ])
      } else {
        setMessages((list) => [
          ...list.filter((m) => !m.streaming && !m.pending),
          {
            role: 'assistant',
            text: limited
              ? t('copilot.quotaOut', { cap: e?.quota?.cap ?? 40, time: quotaClock(e?.quota?.resetAt) })
              : t('copilot.notCovered'),
            facts: [{ k: t('copilot.status'), v: limited ? t('copilot.limitShort') : t('copilot.offline') }],
            intent: 'unavailable',
          },
        ])
      }
    }
    setBusy(false)
    inputRef.current?.focus()
    try {
      await db.insertShared('copilot_ledger', {
        ts: new Date().toISOString(),
        day: new Date().toISOString().slice(0, 10),
        period: month,
        intent: 'ai',
        outcome,
        engine,
        questionChars: question.length,
      })
    } catch {
      /* the ledger is an audit convenience, not a blocker */
    }
  }

  return (
    <div className="space-y-4">
      <PageIntro title={t('nav.copilot')} subtitle={t('copilot.aiNote')}>
        <Badge tone="teal">{t('copilot.aiBadge')}</Badge>
      </PageIntro>

      <Card className="flex min-h-[26rem] flex-col overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] px-4 py-3">
            <div className="flex items-center gap-2 text-[12.5px] font-semibold text-[var(--navy)]">
              <Sparkles size={15} className="text-teal-600" />
              {t('copilot.ask')}
            </div>
            <div className="flex items-center gap-2">
              {quota ? (
                <span
                  className={
                    'num rounded-full px-2 py-0.5 text-[10.5px] font-semibold ' +
                    (quota.remaining === 0
                      ? 'bg-rose-50 text-rose-700'
                      : quota.remaining <= 10
                        ? 'bg-amber-50 text-amber-700'
                        : 'bg-[var(--neutral-soft)] text-[var(--ink-soft)]')
                  }
                  title={t('copilot.quotaLabel')}
                >
                  {quota.remaining === 0
                    ? t('copilot.quotaOut', { cap: quota.cap, time: quotaClock(quota.resetAt, lang) })
                    : quota.remaining <= 10
                      ? t('copilot.quotaLow', { n: quota.remaining, time: quotaClock(quota.resetAt, lang) })
                      : t('copilot.quotaLeft', { n: quota.remaining, cap: quota.cap })}
                </span>
              ) : null}
              <span className="text-[10.5px] text-[var(--muted)]">
                {financeSector ? t('copilot.scopeNote', { n: scopeCount, total: branches.length, month: fmt.monthLabel(month) }) : `${scopeCount} / ${branches.length} ${branchWord} · ${fmt.monthLabel(month)}`}
              </span>
            </div>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
            {messages.length === 0 ? (
              <div className="mx-auto max-w-[34rem] py-6 text-center">
                <div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-xl bg-[var(--teal-soft)] text-teal-700">
                  <Sparkles size={20} />
                </div>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {sampleQuestions.map((text) => (
                    <button
                      key={text}
                      type="button"
                      onClick={() => ask(text)}
                      className="rounded-full border border-[var(--line)] bg-white px-3 py-1.5 text-[11.5px] font-medium text-[var(--ink-soft)] transition hover:border-[var(--teal)] hover:text-[var(--navy)]"
                    >
                      {text}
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
                  {m.structured ? (
                    <div className="space-y-2.5">
                      {m.structured.kind === 'evidence' ? (
                        <p className="text-[12.5px] leading-relaxed text-[var(--ink)]">{m.text}</p>
                      ) : (
                        <p className="text-[13px] font-semibold leading-snug text-[var(--navy)]">{m.structured.headline}</p>
                      )}
                      {m.structured.kind !== 'evidence' && m.structured.why ? (
                        <p className="text-[12px] leading-relaxed text-[var(--ink)]">{m.structured.why}</p>
                      ) : null}
                      {m.structured.rows?.length ? (
                        <div className="tbl-scroll rounded-lg border border-[var(--line)]">
                          <table className="tbl">
                            <thead>
                              <tr>
                                <th>{t('copilot.colBranch')}</th>
                                <th>{t('copilot.colRevenue')}</th>
                                <th>{t('copilot.colProfit')}</th>
                                <th>{t('copilot.colMargin')}</th>
                              </tr>
                            </thead>
                            <tbody>
                              {m.structured.rows.map((r) => (
                                <tr key={r.branchId}>
                                  <td className="font-medium text-[var(--navy)]">{r.branch}</td>
                                  <td className="num">{figs.money(r.revenue)}</td>
                                  <td className="num">{figs.money(r.profit)}</td>
                                  <td className="num">{figs.pct(r.marginPct)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : null}
                      {m.structured.kind === 'computed' ? (
                        <p className="rounded-md bg-[var(--neutral-soft)] px-2.5 py-1.5 text-[10.5px] leading-relaxed text-[var(--ink-soft)]">
                          {m.structured.provisional ? t('copilot.provisionalNote') : t('copilot.computedNote')}
                        </p>
                      ) : null}
                      {m.structured.period || m.structured.state ? (
                        <p className="text-[10.5px] text-[var(--muted)]">
                          {[m.structured.period, m.structured.state].filter(Boolean).join(' · ')}
                        </p>
                      ) : null}
                      {m.structured.sourceLine ? (
                        <p className="text-[10.5px] text-[var(--muted)]">{m.structured.sourceLine}</p>
                      ) : null}
                      {m.structured.route ? (
                        <Link
                          to={m.structured.route}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--teal)] px-3 py-1.5 text-[11.5px] font-semibold text-white transition hover:brightness-95"
                        >
                          {t('copilot.openAction', { screen: t(`nav.${m.structured.actionId}`) })}
                          <ArrowUpRight size={12} />
                        </Link>
                      ) : null}
                    </div>
                  ) : (
                    <p className={m.role === 'user' ? '' : 'text-[12.5px] leading-relaxed text-[var(--ink)]'}>
                      {m.text}
                      {m.streaming && m.text ? (
                        <span className="ms-0.5 inline-block h-3 w-1.5 animate-pulse rounded-sm bg-teal-600 align-middle" />
                      ) : null}
                    </p>
                  )}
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

            {busy && !messages[messages.length - 1]?.text ? (
              <div className="flex items-center gap-2 text-[11.5px] text-[var(--muted)]">
                <span className="h-3 w-3 animate-spin rounded-full border-2 border-[var(--line-strong)] border-t-teal-500" />
                {t('copilot.streaming')}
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
    </div>
  )
}


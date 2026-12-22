// BSVI Demo — AI analyst edge function.
//
// v2: streams tokens, falls back across models and providers, and enforces a
// per-tenant daily cap in the database before it spends a single call.
//
// The model never sees the database directly: the signed-in client sends a
// context packet built from the same month-source figures the screens use, and
// the function is only reachable with a real user JWT (verified server-side,
// not just decoded).
//
// Keys live only in this function's environment. Nothing here is ever sent to
// the browser: no key, no provider URL, no prompt template.

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

// Our own cap, deliberately far below anything the provider might impose.
// One shared counter per tenant per day (Africa/Cairo day), taken before the call.
const DAILY_CAP = 40
const TIMEZONE = 'Africa/Cairo'
const OWNER_UID = '3e9a5729-5abe-436f-9ad8-522b09e44f11'

type Msg = { role: string; content: string }

type Provider = {
  id: string
  url: string
  keyEnv: string
  headers: Record<string, string>
  models: ModelStep[]
}

type ModelStep = { model: string; maxTokens?: number; reasoningEffort?: string }

// Order is by measured time to first token, fastest first — not by model size.
const PROVIDERS: Provider[] = [
  {
    // Groq is the preferred provider when its key is configured: it is the
    // fastest free option measured here, and openai/gpt-oss-120b writes Arabic
    // well. Without GROQ_API_KEY this entry is skipped entirely, so the app
    // keeps working on the provider below it.
    id: 'groq',
    url: 'https://api.groq.com/openai/v1/chat/completions',
    keyEnv: 'GROQ_API_KEY',
    headers: {},
    models: [
      { model: 'openai/gpt-oss-120b', maxTokens: 1600 },
      { model: 'openai/gpt-oss-20b', maxTokens: 1400 },
    ],
  },
  {
    id: 'openrouter',
    url: 'https://openrouter.ai/api/v1/chat/completions',
    keyEnv: 'OPENROUTER_API_KEY',
    headers: {
      'HTTP-Referer': 'https://bsvi-technology.github.io/pvm/',
      'X-Title': 'PVM by BSVI Technology',
    },
    // Ordered by measured time to first token on a real question, fastest first.
    // The reasoning models need a low effort budget or they spend the whole
    // answer thinking and return nothing.
    models: [
      { model: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free', maxTokens: 1600, reasoningEffort: 'low' },
      { model: 'nvidia/nemotron-3-ultra-550b-a55b:free' },
      { model: 'google/gemma-4-26b-a4b-it:free' },
    ],
  },
]

const PROBE_MODELS = [
  'google/gemma-4-26b-a4b-it:free',
  'google/gemma-4-31b-it:free',
  'nvidia/nemotron-3.5-lightning:free',
  'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
  'nvidia/nemotron-3-ultra-550b-a55b:free',
  'nvidia/nemotron-3.5-super-vl:free',
  'liquid/lfm-3-1.7b:free',
  'meta/muse-ember-1.1:free',
  'recursive/flint-v1.1:free',
  'scaledown/toolcall:free',
]

/** Arabic answers go to the stronger model first: measured, the fast one writes poor Arabic. */
function chainFor(lang: string, provider: Provider): ModelStep[] {
  const chain = provider.models
  if (lang !== 'ar') return chain
  const strong = chain.filter((m) => m.model.includes('550b') || m.model.includes('120b'))
  const rest = chain.filter((m) => !(m.model.includes('550b') || m.model.includes('120b')))
  return [...strong, ...rest]
}

const SYSTEM = (lang: string) => `You are the BSVI analyst inside BSVI Demo, a branch-performance app for an Egyptian microfinance company (Nile Growth Finance). You sit next to a branch manager or analyst and work the numbers with them.

WHAT YOU MAY SAY
1. Use ONLY the DATA packet below. Never invent a branch, a month, a figure or a metric that is not in it.
2. Every number you state must be copied from the packet exactly. Never add, subtract, average or project to produce a new number. If the figure the question needs is not in the packet, say in one sentence which figure is missing and stop there.
3. Compare only what the packet lets you compare: this month against the previous period it carries, and one branch against another. Never compare a branch to something outside the packet, and never invent a reason, a cause or a metaphor to explain a number.
4. Where the packet marks a branch as imported history rather than approved entries, say so in the same sentence. Where it lists a branch as not comparable, do not compare it.
5. The packet is already scoped to what this user may see. Do not speculate about anything outside it.
6. You cannot change anything. Never say you added, saved, registered, updated or sent anything. Offer the next action to the reader.

HOW TO WRITE
7. Reply with exactly three lines and nothing else. No preamble, no markdown, no bullets, no closing remark.
8. Line 1 starts with "HEADLINE: " and is one sentence, at most 20 words, that answers the question with the figure in it.
9. Line 2 starts with "WHY: " and is one or two short declarative sentences naming what drives that figure, using only figures from the packet. No figurative language, no rhetorical questions, no invented comparisons.
10. Line 3 starts with "ACTION: " and is exactly one id from this list, chosen for where the reader should go next: branchHealth, performance, cost, earlyWarning, rollup, forecast, actions. Nothing after the id.
11. Never write a double negative. A negative profit is either "a loss of EGP 90,099" or "profit of EGP -90,099", never both a minus sign and the word loss.
12. Format every number the same way: thousands separators; money as the currency code, a space, then the amount with no decimals (EGP 90,099); percentages to one decimal place with the % sign (19.5%). Latin digits only.
13. Write in ${lang === 'ar' ? 'clear Egyptian Arabic that a branch manager would actually speak. No literal translation of English idioms, no words that only exist in dictionaries.' : 'plain English.'}

DATA packet (JSON):
`

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  })
}

const env = (k: string) => Deno.env.get(k) ?? ''

function cairoDay(d = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(d)
}

/** Next midnight in the user's timezone, as an instant the screen can print. */
function resetAt(d = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIMEZONE, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }).format(d).split(':').map(Number)
  const secondsLeft = 86400 - (parts[0] * 3600 + parts[1] * 60 + parts[2])
  return new Date(d.getTime() + secondsLeft * 1000).toISOString()
}

/** Verify the caller's JWT against GoTrue and return the user id. */
async function verifyUser(token: string): Promise<string | null> {
  if (!token) return null
  const res = await fetch(`${env('SUPABASE_URL')}/auth/v1/user`, {
    headers: { Authorization: `Bearer ${token}`, apikey: env('SUPABASE_ANON_KEY') },
  })
  if (!res.ok) return null
  const user = await res.json().catch(() => null)
  return user?.id ?? null
}

async function tenantOf(uid: string): Promise<string | null> {
  const res = await fetch(
    `${env('SUPABASE_URL')}/rest/v1/members?select=tenant_id&id=eq.${uid}&limit=1`,
    { headers: { apikey: env('SUPABASE_SERVICE_ROLE_KEY'), Authorization: `Bearer ${env('SUPABASE_SERVICE_ROLE_KEY')}` } },
  )
  const rows = await res.json().catch(() => null)
  return Array.isArray(rows) && rows[0]?.tenant_id ? String(rows[0].tenant_id) : null
}

async function quotaTake(tenant: string, day: string): Promise<{ allowed: boolean; used: number; cap: number }> {
  const res = await fetch(`${env('SUPABASE_URL')}/rest/v1/rpc/ai_quota_take`, {
    method: 'POST',
    headers: {
      apikey: env('SUPABASE_SERVICE_ROLE_KEY'),
      Authorization: `Bearer ${env('SUPABASE_SERVICE_ROLE_KEY')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ p_tenant: tenant, p_day: day, p_cap: DAILY_CAP }),
  })
  const rows = await res.json().catch(() => null)
  const row = Array.isArray(rows) ? rows[0] : rows
  if (!row) return { allowed: false, used: DAILY_CAP, cap: DAILY_CAP }
  return { allowed: !!row.allowed, used: Number(row.used), cap: Number(row.cap) }
}

async function quotaRefund(tenant: string, day: string) {
  await fetch(`${env('SUPABASE_URL')}/rest/v1/rpc/ai_quota_refund`, {
    method: 'POST',
    headers: {
      apikey: env('SUPABASE_SERVICE_ROLE_KEY'),
      Authorization: `Bearer ${env('SUPABASE_SERVICE_ROLE_KEY')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ p_tenant: tenant, p_day: day }),
  }).catch(() => null)
}

type Attempt = {
  ok: boolean
  text: string
  ttft: number
  total: number
  model: string
  provider: string
  usage: unknown
  err: string
  reasoningChars?: number
}

/** One streaming call. Calls onDelta for each token; returns timings either way. */
async function streamOnce(
  provider: Provider,
  model: string,
  messages: Msg[],
  onDelta: (t: string) => void,
  tune: { maxTokens?: number; reasoningEffort?: string; deadlineMs?: number } = {},
): Promise<Attempt> {
  const started = performance.now()
  const out: Attempt = { ok: false, text: '', ttft: 0, total: 0, model, provider: provider.id, usage: null, err: '' }
  const key = env(provider.keyEnv)
  if (!key) return { ...out, err: 'no_key', total: performance.now() - started }

  // Hard deadline for one attempt, including a stream that stops mid-answer.
  const controller = new AbortController()
  // One attempt may not outlive the whole-request budget: the caller passes what
  // is left of it, so a slow model cannot eat the reader's patience.
  const deadline = setTimeout(() => controller.abort(), Math.max(4000, tune.deadlineMs ?? 35000))
  let res: Response
  try {
    res = await fetch(provider.url, {
      method: 'POST',
      // A stalled provider must not hold the reader's question open forever:
      // the controller below covers the first byte and the body read alike.
      signal: controller.signal,
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...provider.headers },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.2,
        max_tokens: tune.maxTokens ?? 700,
        ...(tune.reasoningEffort ? { reasoning: { effort: tune.reasoningEffort } } : {}),
        stream: true,
        // Groq rejects a bare `usage` property outright ("property 'usage' is
        // unsupported", 400), which silently pushed every answer onto the next
        // provider. It asks for the same figures through stream_options.
        ...(provider.id === 'groq' ? { stream_options: { include_usage: true } } : { usage: { include: true } }),
        // Groq's gpt-oss models spend the whole allowance thinking unless the
        // effort is set low: measured, the answer came back empty without it.
        ...(provider.id === 'groq' ? { reasoning_effort: tune.reasoningEffort ?? 'low' } : {}),
      }),
    })
  } catch (e) {
    return { ...out, err: `fetch_failed ${String(e).slice(0, 80)}`, total: performance.now() - started }
  }

  if (!res.ok || !res.body) {
    const detail = await res.text().catch(() => '')
    return { ...out, err: `http_${res.status} ${detail.slice(0, 140)}`, total: performance.now() - started }
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let text = ''
  let ttft = 0
  let usage: unknown = null

  while (true) {
    if (controller.signal.aborted) {
      out.err = 'timeout_mid_stream'
      break
    }
    let chunk: ReadableStreamReadResult<Uint8Array>
    try {
      chunk = await reader.read()
    } catch {
      out.err = out.err || 'stream_aborted'
      break
    }
    const { done, value } = chunk
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const events = buffer.split('\n\n')
    buffer = events.pop() ?? ''
    for (const event of events) {
      const line = event.split('\n').find((l) => l.startsWith('data:'))
      if (!line) continue
      const payload = line.slice(5).trim()
      if (!payload || payload === '[DONE]') continue
      let parsed: any
      try {
        parsed = JSON.parse(payload)
      } catch {
        continue
      }
      if (parsed?.error) out.err = String(parsed.error?.message ?? parsed.error).slice(0, 140)
      if (parsed?.usage) usage = parsed.usage
      const reasoning = parsed?.choices?.[0]?.delta?.reasoning
      if (typeof reasoning === 'string' && reasoning.length) out.reasoningChars = (out.reasoningChars || 0) + reasoning.length
      const delta = parsed?.choices?.[0]?.delta?.content
      if (typeof delta === 'string' && delta.length) {
        if (!ttft) ttft = performance.now() - started
        text += delta
        onDelta(delta)
      }
    }
  }

  clearTimeout(deadline)
  out.text = text.trim()
  out.ttft = Math.round(ttft)
  out.total = Math.round(performance.now() - started)
  out.usage = usage
  out.ok = out.text.length > 0
  if (!out.ok && !out.err) out.err = 'empty_answer'
  return out
}

function buildMessages(body: any): { messages: Msg[]; question: string; lang: string } {
  const question = String(body?.question ?? '').slice(0, 2000)
  const lang = body?.lang === 'ar' ? 'ar' : 'en'
  const packet = body?.context
  const history = Array.isArray(body?.history) ? body.history.slice(-6) : []
  /**
   * The reword packet.
   *
   * The model never computes anything: the app already has the answer. Sending
   * it the whole company packet costs about ten thousand tokens, which the free
   * tier refuses outright ("Request too large ... tokens per minute (TPM):
   * Limit 8000"). The app therefore sends the computed sentence, its figures,
   * the period, the source and the data state, and the model only rewords them.
   */
  const reword = body?.reword
  if (reword && typeof reword === 'object') {
    const sys =
      lang === 'ar'
        ? 'أعد صياغة إجابة محسوبة لمسؤول أعمال. استخدم الأرقام المعطاة فقط، ولا تضف أو تحذف أو تغيّر أي رقم. جملتان قصيرتان ثم توقف.'
        : 'You reword one computed answer for a business reader. Use only the figures given. Never add, drop or change a number. Two short sentences, then nothing else.'
    const user = [
      `Question: ${String(reword.question ?? question).slice(0, 300)}`,
      `Computed answer: ${String(reword.answer ?? '').slice(0, 600)}`,
      `Figures: ${String(reword.figures ?? '').slice(0, 600)}`,
      `Period: ${String(reword.period ?? '').slice(0, 60)}`,
      `Source: ${String(reword.source ?? '').slice(0, 200)}`,
      `Data state: ${String(reword.state ?? '').slice(0, 200)}`,
      lang === 'ar' ? 'أعد صياغتها بنفس الأرقام.' : 'Reword it, same figures.',
    ].join('\n')
    return { messages: [{ role: 'system', content: sys }, { role: 'user', content: user }], question, lang }
  }
  const messages: Msg[] = [
    { role: 'system', content: SYSTEM(lang) + JSON.stringify(packet).slice(0, 24000) },
    ...history.map((m: any) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: String(m.content ?? '').slice(0, 1200),
    })),
    { role: 'user', content: question },
  ]
  return { messages, question, lang }
}


// Nothing in this function may wait without a ceiling. Each pre-flight call is
// raced against a short timer so a stalled dependency returns a labelled error
// instead of an open connection.
async function raceMs<T>(label: string, ms: number, work: Promise<T>): Promise<T> {
  let t: any
  const guard = new Promise<never>((_, reject) => {
    t = setTimeout(() => reject(new Error('stage_timeout:' + label)), ms)
  })
  try {
    return await Promise.race([work, guard])
  } finally {
    clearTimeout(t)
  }
}


Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })

  try {
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
    const uid = await raceMs('auth', 4000, verifyUser(token))
    if (!uid) return json({ error: 'not_authenticated' }, 401)

    const body = await req.json().catch(() => null)
    const { messages, question, lang } = buildMessages(body)
    // A reword request carries the computed answer instead of the packet.
    if (!question || (!body?.context && !body?.reword)) return json({ error: 'missing_question_or_context' }, 400)

    // ── Owner-only probe: time each candidate on the same real question. ──
    if (body?.probe === true) {
      if (uid !== OWNER_UID) return json({ error: 'not_allowed' }, 403)

      const results = []
      const provider = PROVIDERS[0]
      const variant = body?.variant === 'lowreason' || body?.variant === 'fast2' ? body.variant : null
      const list = variant === 'lowreason'
        ? ['nvidia/nemotron-3.5-lightning:free', 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free', 'google/gemma-4-26b-a4b-it:free', 'google/gemma-4-31b-it:free']
        : variant === 'fast2'
          ? ['google/gemma-4-26b-a4b-it:free', 'meta/muse-ember-1.1:free', 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free']
          : PROBE_MODELS
      const tune = variant === 'lowreason' ? { maxTokens: 900, reasoningEffort: 'low' } : variant === 'fast2' ? { maxTokens: 1600 } : {}
      for (const model of list) {
        const attempt = await streamOnce(provider, model, messages, () => {}, tune)
        results.push({
          provider: provider.id,
          model,
          ok: attempt.ok,
          ttftMs: attempt.ttft,
          totalMs: attempt.total,
          chars: attempt.text.length,
          reasoningChars: attempt.reasoningChars || 0,
          err: attempt.err.slice(0, 90),
          sample: attempt.text.slice(0, 90),
        })
      }
      return json({ probe: true, results })
    }

    const tenant = await raceMs('tenant', 3000, tenantOf(uid))
    if (!tenant) return json({ error: 'no_tenant' }, 403)

    const day = cairoDay()
    const quota = await raceMs('quota', 3000, quotaTake(tenant, day))
    if (!quota.allowed) {
      return json({
        error: 'quota_exhausted',
        quota: { used: quota.used, cap: quota.cap, remaining: 0, resetAt: resetAt() },
      }, 429)
    }
    const quotaMeta = {
      used: quota.used,
      cap: quota.cap,
      remaining: Math.max(0, quota.cap - quota.used),
      resetAt: resetAt(),
    }

    const encoder = new TextEncoder()
    const stream = new ReadableStream({
      async start(controller) {
        // The reader must never be left watching a spinner. Three things enforce
        // that here: a short whole-request budget, a per-attempt abort, and a
        // watchdog that closes the stream even if a provider call never returns.
        // Every close goes through one guard, because a stream that is never
        // closed is exactly the hang this is here to prevent.
        let didClose = false
        const send = (obj: unknown) => {
          if (didClose) return
          try {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`))
          } catch (e) {
          }
        }
        // Closing is independent of a failed write: a stream that cannot be
        // written to still has to be closed, or the reader waits forever.
        const finish = () => {
          if (didClose) return
          didClose = true
          try {
            controller.close()
          } catch (e) {
          }
        }
        send({ type: 'meta', quota: quotaMeta })

        let answered = false
        let lastErr = ''
        const startedAt = Date.now()
        const BUDGET_MS = 34000
        const watchdog = setTimeout(() => {
          if (!answered) {
            send({ type: 'error', code: 'assistant_unavailable', detail: 'watchdog', elapsedMs: Date.now() - startedAt, quota: quotaMeta })
          }
          finish()
        }, 38000)
        for (const provider of PROVIDERS) {
          if (!Deno.env.get(provider.keyEnv)) continue
          for (const step of chainFor(lang, provider)) {
            const remaining = BUDGET_MS - (Date.now() - startedAt)
            if (remaining < 3000) {
              lastErr = lastErr || 'budget_exhausted'
              break
            }
            const model = step.model
            let attempt: any
            try {
              attempt = await streamOnce(provider, model, messages, (text) => {
              answered = true
              send({ type: 'delta', text })
              }, { maxTokens: step.maxTokens, reasoningEffort: step.reasoningEffort, deadlineMs: Math.min(20000, remaining) })
            } catch (e) {
              lastErr = 'attempt_threw ' + String(e).slice(0, 100)
              continue
            }
            if (attempt.ok) {
              send({
                type: 'done',
                model: attempt.model,
                provider: attempt.provider,
                usage: attempt.usage,
                timings: { ttftMs: attempt.ttft, totalMs: attempt.total },
                quota: quotaMeta,
              })
              clearTimeout(watchdog)
              finish()
              return
            }
            lastErr = attempt.err || 'unknown'
            // A model that failed before its first token is safe to replace.
            if (answered) break
          }
          if (answered) break
        }

        clearTimeout(watchdog)
        if (!answered) {
          // Give the question back: a question the app could not answer is not
          // a question spent.
          try {
            await quotaRefund(tenant, day)
          } catch {
            /* the reader's answer matters more than the refund */
          }
        }
        send({
          type: 'error',
          code: answered ? 'interrupted' : 'assistant_unavailable',
          detail: lastErr.slice(0, 160),
          elapsedMs: Date.now() - startedAt,
          quota: answered ? quotaMeta : { ...quotaMeta, used: Math.max(0, quotaMeta.used - 1), remaining: Math.min(quotaMeta.cap, quotaMeta.remaining + 1) },
        })
        finish()
      },
    })

    return new Response(stream, {
      headers: {
        ...CORS,
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'X-Accel-Buffering': 'no',
      },
    })
  } catch (e) {
    return json({ error: 'assistant_failed', detail: String(e).slice(0, 200) }, 500)
  }
})

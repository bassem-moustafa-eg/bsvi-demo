/**
 * Server backend (Supabase). Postgres holds every row; row-level security on the
 * server decides what each signed-in account can read and write, so the browser
 * never receives another branch's numbers.
 *
 * The anon key below is public by design. It grants nothing on its own: every
 * request carries the user's own JWT and is filtered by RLS.
 */
import { createClient } from '@supabase/supabase-js'

const URL = import.meta.env.VITE_SUPABASE_URL || ''
const ANON = import.meta.env.VITE_SUPABASE_ANON_KEY || ''

export const backendEnabled = Boolean(URL && ANON)
export const backendUrl = URL
export const backendAnon = ANON

export const supabase = backendEnabled
  ? createClient(URL, ANON, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    })
  : null

/**
 * An invitation or password-reset link arrives with its tokens in the address
 * bar. The client is deliberately not set to read the URL on its own, so the
 * tokens are taken here, once, and turned into a session. Returns true when a
 * link was consumed, which is the caller's signal to ask for a password.
 */
export async function backendAcceptInviteLink() {
  if (!supabase || typeof window === 'undefined') return false
  const hash = window.location.hash || ''
  if (!/access_token=/.test(hash)) return false
  if (!/type=(invite|recovery|signup)/.test(hash)) return false
  // The link lands on `#/set-password#access_token=...`, so the token fragment
  // is the part after the LAST '#'. Parsing the whole hash put the route and the
  // first token in one key and lost the session entirely.
  const fragment = hash.split('#').filter(Boolean).pop() || ''
  const params = new URLSearchParams(fragment)
  const access_token = params.get('access_token')
  const refresh_token = params.get('refresh_token')
  if (!access_token || !refresh_token) return false
  const { error } = await supabase.auth.setSession({ access_token, refresh_token })
  if (error) return false
  window.history.replaceState(null, '', `${window.location.pathname}#/set-password`)
  return true
}

export async function backendSignIn(email, password) {
  if (!supabase) throw new Error('NO_BACKEND')
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) {
    const err = new Error(/invalid/i.test(error.message) ? 'INVALID_CREDENTIALS' : error.message)
    err.code = error.status
    throw err
  }
  return data
}

/**
 * The public demo account, without shipping its password to the browser: the
 * demo-guest function mints a session server-side and this only adopts it.
 */
export async function backendGuestSignIn() {
  if (!supabase) throw new Error('NO_BACKEND')
  const res = await fetch(`${URL}/functions/v1/demo-guest`, {
    method: 'POST',
    headers: { apikey: ANON, 'Content-Type': 'application/json' },
    body: '{}',
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok || !body?.access_token) throw new Error(body?.error || 'GUEST_UNAVAILABLE')
  const { error } = await supabase.auth.setSession({
    access_token: body.access_token,
    refresh_token: body.refresh_token,
  })
  if (error) throw error
  return body
}

/**
 * Sends one invitation email through the project's own function, which talks to
 * Brevo with a key the browser never sees. Returns Brevo's message id so the
 * screen can show whether the mail was accepted for delivery.
 */
export async function backendInviteMail({ email, link, company, inviter, role }) {
  if (!supabase) throw new Error('NO_BACKEND')
  const res = await fetch(`${URL}/functions/v1/invite-mail`, {
    method: 'POST',
    headers: { apikey: ANON, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, link, company, inviter, role }),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok || !body?.sent) {
    const err = new Error(body?.error || 'INVITE_MAIL_FAILED')
    err.detail = body?.detail || null
    err.status = res.status
    throw err
  }
  return body
}

export async function backendSignOut() {
  if (supabase) await supabase.auth.signOut()
}

export async function backendSession() {
  if (!supabase) return null
  const { data } = await supabase.auth.getSession()
  return data?.session ?? null
}

export async function backendMember() {
  if (!supabase) return null
  const { data, error } = await supabase.from('members').select('*').limit(1).maybeSingle()
  if (error) throw error
  return data
}

/** Every record this account may see. RLS does the filtering, not the client. */
export async function backendRecords() {
  if (!supabase) throw new Error('NO_BACKEND')
  const page = 1000
  const out = []
  for (let from = 0; ; from += page) {
    const { data, error } = await supabase
      .from('records')
      .select('id,collection,doc_id,branch_id,region_id,data')
      .order('id', { ascending: true })
      .range(from, from + page - 1)
    if (error) throw error
    out.push(...(data || []))
    if (!data || data.length < page) break
  }
  return out
}

/**
 * Read every row this account may see, straight over REST with the user's own
 * token. Used at sign-in so the client cannot depend on the JS builder layer.
 */
export async function backendRecordsRaw() {
  const session = await backendSession()
  const token = session?.access_token
  if (!token) throw new Error('NOT_SIGNED_IN')
  const out = []
  for (let from = 0; from < 20000; from += 1000) {
    const res = await fetch(
      `${URL}/rest/v1/records?select=id,collection,doc_id,branch_id,region_id,data&order=id.asc`,
      { headers: { apikey: ANON, Authorization: `Bearer ${token}`, Range: `${from}-${from + 999}` } },
    )
    if (!res.ok) throw new Error(`records_${res.status}`)
    const page = await res.json()
    out.push(...page)
    if (page.length < 1000) break
  }
  return out
}

export async function backendMemberRaw() {
  const session = await backendSession()
  const token = session?.access_token
  if (!token) throw new Error('NOT_SIGNED_IN')
  const res = await fetch(`${URL}/rest/v1/members?select=*&limit=1`, {
    headers: { apikey: ANON, Authorization: `Bearer ${token}` },
  })
  if (!res.ok) throw new Error(`member_${res.status}`)
  const rows = await res.json()
  return Array.isArray(rows) && rows.length ? rows[0] : null
}

/**
 * The company the signed-in person belongs to. Every write has to carry it:
 * the row-level policy on records compares the row's tenant with the writer's
 * own, so a row written without it is refused by Postgres, not by the screen.
 */
let tenantCache = null
export async function backendTenantId() {
  if (tenantCache) return tenantCache
  // Only a real answer is cached: a call made before sign-in must not pin the
  // company to nothing for the rest of the session.
  try {
    const member = await backendMemberRaw()
    if (member?.tenant_id) tenantCache = member.tenant_id
  } catch {
    /* not signed in yet, ask again next time */
  }
  return tenantCache
}

/**
 * Record ids are the database primary key, and the starter rows of every
 * company carry the same document ids, so a plain "collection:doc" id belongs
 * to whichever company wrote it first. When a write is refused because the id
 * is held by another company, the same document is written under a
 * company-qualified id instead, and remembered for the session. Reads are
 * unaffected: the app keys rows by doc_id, which Postgres has already scoped to
 * this company.
 */
const qualified = new Set()
/**
 * Remember which documents this company already holds under a qualified id, so
 * a later session goes straight to the right key instead of being refused once
 * per document.
 */
export function rememberQualifiedRecords(records, tenantId) {
  if (!tenantId) return
  for (const rec of records || []) {
    const id = String(rec?.id || '')
    if (!id.includes(`:${tenantId}:`)) continue
    const [collection, , ...rest] = id.split(':')
    const docId = rest.join(':')
    if (collection && docId) qualified.add(docKey(collection, docId))
  }
}
const docKey = (collection, docId) => `${collection}:${docId}`
const qualifiedId = (collection, tenantId, docId) => `${collection}:${tenantId}:${docId}`

export async function backendUpsert(collection, docId, payload, scope = {}) {
  if (!supabase) throw new Error('NO_BACKEND')
  const tenantId = await backendTenantId()
  const row = {
    id: `${collection}:${docId}`,
    collection,
    doc_id: String(docId),
    tenant_id: tenantId,
    branch_id: scope.branchId ?? payload?.branchId ?? null,
    region_id: scope.regionId ?? null,
    // Same wrapper the seeded rows use, so reads are uniform.
    data: { id: String(docId), data: payload, updatedAt: new Date().toISOString() },
    updated_at: new Date().toISOString(),
  }
  const useQualified = qualified.has(docKey(collection, docId)) && tenantId
  const first = useQualified ? { ...row, id: qualifiedId(collection, tenantId, docId) } : row
  let { error } = await supabase.from('records').upsert(first, { onConflict: 'id' })
  if (error && !useQualified && tenantId) {
    // The id is taken by another company: write the same document under a
    // company-qualified id rather than touching a row that is not ours.
    qualified.add(docKey(collection, docId))
    const retry = { ...row, id: qualifiedId(collection, tenantId, docId) }
    const second = await supabase.from('records').upsert(retry, { onConflict: 'id' })
    if (!second.error) return retry
    throw second.error
  }
  if (error) throw error
  return first
}

/**
 * Delete one document.
 *
 * A delete that matches no row comes back without an error, so "no error" is
 * not proof that anything was removed: the row may be another company's, or
 * out of this member's scope, and row-level security simply matched nothing.
 * The caller is told what actually happened, and a delete that changed nothing
 * is a failure rather than a quiet success.
 */
export async function backendDelete(collection, docId) {
  if (!supabase) throw new Error('NO_BACKEND')
  const tenantId = await backendTenantId()
  const ids = [`${collection}:${docId}`]
  if (tenantId) ids.push(qualifiedId(collection, tenantId, docId))
  let lastError = null
  for (const id of ids) {
    const { data, error } = await supabase.from('records').delete().eq('id', id).select('id')
    if (error) {
      lastError = error
      continue
    }
    if (Array.isArray(data) && data.length) return { deleted: true, id }
  }
  if (lastError) throw lastError
  const err = new Error('DELETE_AFFECTED_NO_ROW')
  err.code = 'NO_ROW'
  throw err
}

/**
 * Ask the analyst. The edge function holds the model key; the browser only ever
 * sends the packet this user is allowed to see plus the question.
 */
export async function askAnalyst({ question, context, lang = 'en', history = [] }) {
  if (!backendEnabled) {
    const err = new Error('NO_BACKEND')
    throw err
  }
  const session = await backendSession()
  if (!session?.access_token) {
    const err = new Error('NOT_SIGNED_IN')
    throw err
  }
  const res = await fetch(`${URL}/functions/v1/ai`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: ANON,
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({ question, context, lang, history }),
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(json.error || 'ASSISTANT_UNAVAILABLE')
    err.status = res.status
    throw err
  }
  return json
}

/**
 * Ask the analyst and read the answer as it streams.
 *
 * The edge function holds the model key, enforces the daily allowance before it
 * spends a call, and streams tokens back as server-sent events. Nothing about
 * the provider (key, URL, model order) reaches this side.
 */
export async function askAnalystStream({
  question,
  context,
  lang = 'en',
  history = [],
  reword,
  onMeta,
  onDelta,
  onSilence,
  silenceMs = 8000,
  signal,
  firstTokenMs = 40000,
  hardCapMs = 60000,
}) {
  if (!backendEnabled) throw new Error('NO_BACKEND')
  const session = await backendSession()
  if (!session?.access_token) throw new Error('NOT_SIGNED_IN')

  // Two client-side deadlines, because a reader must never be left watching a
  // spinner. The first covers "no token yet"; the second caps the whole answer.
  // Both are ours, so they fire even if the server never sends a terminal event.
  const local = new AbortController()
  const onOuterAbort = () => local.abort()
  if (signal) {
    if (signal.aborted) local.abort()
    else signal.addEventListener('abort', onOuterAbort, { once: true })
  }
  let firstTokenSeen = false
  let timedOut = false
  const firstTimer = setTimeout(() => {
    if (!firstTokenSeen) {
      timedOut = true
      local.abort()
    }
  }, firstTokenMs)
  // No token yet: tell the caller so it can put something useful on screen, but
  // keep reading, so the server still finishes (and refunds) its own request.
  const silenceTimer = setTimeout(() => {
    if (!firstTokenSeen) onSilence?.()
  }, silenceMs)
  const capTimer = setTimeout(() => {
    timedOut = true
    local.abort()
  }, hardCapMs)
  const cleanup = () => {
    clearTimeout(firstTimer)
    clearTimeout(silenceTimer)
    clearTimeout(capTimer)
    if (signal) signal.removeEventListener('abort', onOuterAbort)
  }

  let res
  try {
    res = await fetch(`${URL}/functions/v1/ai`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: ANON,
      Authorization: `Bearer ${session.access_token}`,
    },
      // The reword packet is small on purpose: the model only ever restates the
      // computed answer, and the full packet is over the free tier's ceiling.
      body: JSON.stringify({ question, context, lang, history, stream: true, ...(reword ? { reword } : {}) }),
      signal: local.signal,
    })
  } catch (e) {
    cleanup()
    if (timedOut) return { text: '', meta: null, done: null, failure: { code: 'timeout' } }
    throw e
  }

  if (!res.ok) {
    cleanup()
    const json = await res.json().catch(() => ({}))
    const err = new Error(json.error || 'ASSISTANT_UNAVAILABLE')
    err.status = res.status
    err.quota = json.quota || null
    throw err
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let text = ''
  let meta = null
  let finishedEvent = null
  let failure = null

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
    buffer += decoder.decode(value, { stream: true })
    const events = buffer.split('\n\n')
    buffer = events.pop() ?? ''
    for (const event of events) {
      const line = event.split('\n').find((l) => l.startsWith('data:'))
      if (!line) continue
      let payload
      try {
        payload = JSON.parse(line.slice(5).trim())
      } catch {
        continue
      }
        if (payload.type === 'meta') {
          meta = payload.quota || null
          onMeta?.(meta)
        } else if (payload.type === 'delta') {
          firstTokenSeen = true
          text += payload.text
          onDelta?.(payload.text, text)
        } else if (payload.type === 'done') {
          finishedEvent = payload
        } else if (payload.type === 'error') {
          failure = payload
        }
      }
    }
  } catch (e) {
    // An abort is our own deadline firing: report it as a timeout, not a crash.
    if (!timedOut && !local.signal.aborted) throw e
  } finally {
    cleanup()
    try {
      await reader.cancel()
    } catch {
      /* already closed */
    }
  }

  // A stream that ends without a terminal event is a failed answer, not an empty one.
  if (!finishedEvent && !failure) failure = { code: timedOut ? 'timeout' : 'no_answer', quota: meta }
  return { text, meta, done: finishedEvent, failure }
}

/**
 * Invitation work happens on the server. This calls the function with the
 * signed-in person's own session and returns its JSON body whatever the status,
 * so the screen can show the real reason a send was refused.
 */
export async function callAdminInvite(payload) {
  const { data } = await supabase.auth.getSession()
  const token = data?.session?.access_token
  const res = await fetch(`${URL}/functions/v1/admin-invite`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: ANON,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload || {}),
  })
  let body = {}
  try {
    body = await res.json()
  } catch {
    body = { error: 'BAD_RESPONSE' }
  }
  return { status: res.status, ...body }
}

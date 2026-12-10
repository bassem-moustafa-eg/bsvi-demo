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

export const supabase = backendEnabled
  ? createClient(URL, ANON, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    })
  : null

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

export async function backendUpsert(collection, docId, payload, scope = {}) {
  if (!supabase) throw new Error('NO_BACKEND')
  const row = {
    id: `${collection}:${docId}`,
    collection,
    doc_id: String(docId),
    branch_id: scope.branchId ?? payload?.branchId ?? null,
    region_id: scope.regionId ?? null,
    // Same wrapper the seeded rows use, so reads are uniform.
    data: { id: String(docId), data: payload, updatedAt: new Date().toISOString() },
    updated_at: new Date().toISOString(),
  }
  const { error } = await supabase.from('records').upsert(row, { onConflict: 'id' })
  if (error) throw error
  return row
}

export async function backendDelete(collection, docId) {
  if (!supabase) throw new Error('NO_BACKEND')
  const { error } = await supabase.from('records').delete().eq('id', `${collection}:${docId}`)
  if (error) throw error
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

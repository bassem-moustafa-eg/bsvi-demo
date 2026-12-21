// Exchanges an investor share link for a short-lived session on the read-only
// guest identity. The link itself is the only credential: no e-mail, no
// password. Revoked or expired links are refused here, so revoking a link stops
// it working rather than only hiding it from the list.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const GUEST_EMAIL = 'guest.viewer@pvm.demo'

const svc = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
)

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

async function ensureGuest() {
  const { data } = await svc.auth.admin.listUsers({ page: 1, perPage: 200 })
  const found = (data?.users || []).find((u) => u.email === GUEST_EMAIL)
  if (found) return found.id
  const { data: made, error } = await svc.auth.admin.createUser({
    email: GUEST_EMAIL,
    email_confirm: true,
    password: crypto.randomUUID() + crypto.randomUUID(),
    user_metadata: { full_name: 'Guest Viewer', guest: true },
  })
  if (error) throw error
  return made.user?.id
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return reply({ error: 'METHOD' }, 405)

  let token = ''
  let action = 'open'
  try {
    const body = await req.json()
    token = String(body?.token || '')
    action = String(body?.action || 'open')
  } catch {
    return reply({ error: 'BAD_REQUEST' }, 400)
  }
  if (!token) return reply({ error: 'LINK_INVALID' }, 403)

  const { data: link, error: readErr } = await svc
    .from('guest_links')
    .select('id, token, expires_at, revoked, opens')
    .eq('token', token)
    .maybeSingle()

  if (readErr) return reply({ error: 'GUEST_UNAVAILABLE', detail: readErr.message, code: readErr.code }, 500)
  if (!link) return reply({ error: 'LINK_INVALID' }, 403)
  if (link.revoked) return reply({ error: 'LINK_REVOKED' }, 403)
  if (new Date(link.expires_at).getTime() < Date.now()) return reply({ error: 'LINK_EXPIRED' }, 403)

  // Liveness check for a guest who already holds a session: revoking or
  // expiring a link must end that session, not only the next attempt to open it.
  if (action === 'check') {
    return reply({ ok: true, expires_at: link.expires_at, link_id: link.id })
  }

  try {
    const uid = await ensureGuest()
    if (!uid) return reply({ error: 'GUEST_UNAVAILABLE' }, 500)

    const { data: made, error } = await svc.auth.admin.generateLink({
      type: 'magiclink',
      email: GUEST_EMAIL,
    })
    if (error) return reply({ error: 'LINK_MINT_FAILED', detail: error.message }, 500)

    const hashed = made?.properties?.hashed_token
    if (!hashed) return reply({ error: 'LINK_MINT_FAILED' }, 500)

    await svc
      .from('guest_links')
      .update({ last_opened: new Date().toISOString(), opens: ((link as any).opens || 0) + 1 })
      .eq('id', link.id)

    return reply({
      email: GUEST_EMAIL,
      token_hash: hashed,
      expires_at: link.expires_at,
      link_id: link.id,
    })
  } catch (err) {
    return reply({ error: 'GUEST_UNAVAILABLE', detail: String((err as Error)?.message || err) }, 500)
  }
})

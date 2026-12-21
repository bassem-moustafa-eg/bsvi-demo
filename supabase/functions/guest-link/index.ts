// Exchanges an investor share link for a short-lived session on the read-only
// guest identity. The link itself is the only credential: no e-mail, no
// password. Revoked or expired links are refused here, so revoking a link stops
// it working rather than only hiding it from the list.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// One guest identity per link, carrying the company the link belongs to.
//
// A single shared identity cannot say which company a session was minted for,
// so the database could only ask "does any company have a live link?" — and with
// two live links, any session read both companies. The identity is now derived
// from the link, and the company travels in app_metadata, which the policies read
// from the token. `guest.viewer@pvm.demo` is kept for sessions minted before
// this change; it carries no company and keeps the older, wider rule.
const LEGACY_GUEST_EMAIL = 'guest.viewer@pvm.demo'
const guestEmailFor = (linkId: string) => `guest+${linkId}@pvm.demo`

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

/**
 * The guest account for one link, created once and reused. The company it may
 * read is stamped into app_metadata, which is the part of the token a client
 * cannot change: user_metadata would be editable by the session itself.
 */
async function ensureGuest(email: string, tenantId: string | null) {
  const { data } = await svc.auth.admin.listUsers({ page: 1, perPage: 1000 })
  const found = (data?.users || []).find((u) => u.email === email)
  if (found) {
    // Keep the stamp current: a link moved to another company must not keep
    // reading the old one.
    const stamped = (found.app_metadata as Record<string, unknown> | undefined)?.tenant_id ?? null
    if ((stamped || null) !== (tenantId || null)) {
      await svc.auth.admin.updateUserById(found.id, {
        app_metadata: { ...(found.app_metadata || {}), guest: true, tenant_id: tenantId },
      })
    }
    return found.id
  }
  const { data: made, error } = await svc.auth.admin.createUser({
    email,
    email_confirm: true,
    password: crypto.randomUUID() + crypto.randomUUID(),
    app_metadata: { guest: true, tenant_id: tenantId },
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
    .select('id, token, tenant_id, expires_at, revoked, opens')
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
    const email = link.tenant_id ? guestEmailFor(String(link.id)) : LEGACY_GUEST_EMAIL
    const uid = await ensureGuest(email, link.tenant_id ? String(link.tenant_id) : null)
    if (!uid) return reply({ error: 'GUEST_UNAVAILABLE' }, 500)

    const { data: made, error } = await svc.auth.admin.generateLink({
      type: 'magiclink',
      email,
    })
    if (error) return reply({ error: 'LINK_MINT_FAILED', detail: error.message }, 500)

    const hashed = made?.properties?.hashed_token
    if (!hashed) return reply({ error: 'LINK_MINT_FAILED' }, 500)

    await svc
      .from('guest_links')
      .update({ last_opened: new Date().toISOString(), opens: ((link as any).opens || 0) + 1 })
      .eq('id', link.id)

    return reply({
      email,
      token_hash: hashed,
      expires_at: link.expires_at,
      link_id: link.id,
    })
  } catch (err) {
    return reply({ error: 'GUEST_UNAVAILABLE', detail: String((err as Error)?.message || err) }, 500)
  }
})

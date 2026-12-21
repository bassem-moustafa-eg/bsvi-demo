/**
 * demo-guest — issues a session for the public read-only demo account.
 *
 * The demo password is never shipped in the browser bundle: the function mints a
 * one-time magic-link token for the fixed demo identity with the service role,
 * exchanges it server-side, and returns only the session tokens. The account
 * itself is read-only (can_write = false, view-only role) and lives in its own
 * seeded tenant, so the session can read the demo company and nothing else.
 */
const DEMO_EMAIL = 'demo@pvm.demo'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'method' }, 405)

  const url = Deno.env.get('SUPABASE_URL')
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const anon = Deno.env.get('SUPABASE_ANON_KEY') || service
  if (!url || !service) return json({ error: 'not configured' }, 500)

  try {
    const linkRes = await fetch(`${url}/auth/v1/admin/generate_link`, {
      method: 'POST',
      headers: { apikey: service, Authorization: `Bearer ${service}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'magiclink', email: DEMO_EMAIL }),
    })
    const link = await linkRes.json()
    if (!linkRes.ok || !link?.hashed_token) {
      return json({ error: 'link failed', detail: link?.msg || link?.message || linkRes.status }, 502)
    }
    const verifyRes = await fetch(`${url}/auth/v1/verify`, {
      method: 'POST',
      headers: { apikey: anon, 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'magiclink', token_hash: link.hashed_token }),
    })
    const session = await verifyRes.json()
    if (!verifyRes.ok || !session?.access_token) {
      return json({ error: 'verify failed', detail: session?.msg || session?.error_description || verifyRes.status }, 502)
    }
    return json({
      access_token: session.access_token,
      refresh_token: session.refresh_token,
      expires_in: session.expires_in,
      expires_at: session.expires_at,
      email: session.user?.email || DEMO_EMAIL,
    })
  } catch (e) {
    return json({ error: String(e?.message || e) }, 500)
  }
})

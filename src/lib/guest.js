import { supabase, backendEnabled, backendUrl, backendAnon } from './backend'
import { restore } from './session'

/**
 * Investor share links. The visitor opens a link that carries a token, the
 * guest-link function checks it is live and mints a magic-link token for the
 * read-only guest identity, and the browser exchanges that for a session. No
 * credential is typed and no credential is sent in the link.
 */
export const GUEST_ROUTE = /^#\/guest\/([A-Za-z0-9]+)/

export function guestTokenFromUrl() {
  const hash = String(window.location.hash || '')
  const direct = hash.match(GUEST_ROUTE)
  if (direct) return direct[1]
  const query = hash.split('?')[1] || ''
  const params = new URLSearchParams(query)
  return params.get('t') || params.get('token') || ''
}

export function guestLinkFor(token) {
  const { origin, pathname } = window.location
  return `${origin}${pathname}#/guest/${token}`
}

export function newGuestToken() {
  const bytes = new Uint8Array(18)
  window.crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

const ERROR_COPY = {
  LINK_INVALID: 'This link is not valid.',
  LINK_REVOKED: 'This link was revoked by the owner.',
  LINK_EXPIRED: 'This link has expired.',
  GUEST_UNAVAILABLE: 'The guest session could not be created. Try again or ask for a new link.',
}

export async function enterAsGuest(token) {
  if (!backendEnabled) throw new Error('This build is not connected to the server.')
  const res = await fetch(`${backendUrl}/functions/v1/guest-link`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: backendAnon },
    body: JSON.stringify({ token }),
  })
  let data = {}
  try {
    data = await res.json()
  } catch {
    data = {}
  }
  if (!res.ok) {
    const err = new Error(ERROR_COPY[data.error] || 'This link cannot be opened.')
    err.code = data.error || 'LINK_INVALID'
    throw err
  }
  const { error } = await supabase.auth.verifyOtp({ type: 'magiclink', token_hash: data.token_hash })
  if (error) throw new Error('The guest session could not be started.')
  try {
    window.localStorage.setItem('pvm.guest.expires', String(data.expires_at || ''))
    window.localStorage.setItem('pvm.guest.link', String(data.link_id || ''))
    window.localStorage.setItem('pvm.guest.token', token)
  } catch {
    /* storage may be blocked; the banner simply shows no expiry */
  }
  // The link address is not a route in the app, so the first render landed on
  // the catch-all page. A real navigation to the home route mounts the app with
  // the guest session already stored, which is the only reliable way to leave
  // the link address behind.
  window.location.replace(`${window.location.pathname}#/`)
  return restore()
}

export function guestExpiry() {
  try {
    return window.localStorage.getItem('pvm.guest.expires') || ''
  } catch {
    return ''
  }
}

/**
 * A guest session outlives a page reload, so the link behind it is re-checked on
 * every boot. A revoked or expired link ends the session here, and the visitor
 * is told why instead of meeting an empty app.
 */
export function guestTokenStored() {
  try {
    return Boolean(window.localStorage.getItem('pvm.guest.token'))
  } catch {
    return false
  }
}

export async function guestLinkStillLive() {
  let token = ''
  try {
    token = window.localStorage.getItem('pvm.guest.token') || ''
  } catch {
    token = ''
  }
  if (!token) return { ok: false, message: ERROR_COPY.LINK_INVALID }
  try {
    const res = await fetch(`${backendUrl}/functions/v1/guest-link`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: backendAnon },
      body: JSON.stringify({ token, action: 'check' }),
    })
    if (res.ok) return { ok: true }
    const data = await res.json().catch(() => ({}))
    return { ok: false, message: ERROR_COPY[data.error] || 'This link cannot be opened.' }
  } catch {
    // The network failing is not the link failing: keep the session.
    return { ok: true }
  }
}

export function leaveGuest() {
  try {
    window.localStorage.removeItem('pvm.guest.expires')
    window.localStorage.removeItem('pvm.guest.link')
    window.localStorage.removeItem('pvm.guest.token')
  } catch {
    /* nothing to clear */
  }
}

/**
 * Sign-in, key unwrapping and session persistence.
 *
 * accounts.json carries no passwords: only a salt and each account's bundle
 * keys sealed with a key derived from the password. Sign-in succeeds only when
 * that seal opens, so a wrong password fails cryptographically rather than
 * being compared against a stored hash.
 */

import { deriveKek, unwrapKey, exportKey, importKey } from './crypto'
import { unlock, clearData } from './store'

const SESSION_KEY = 'pvm.session.v3'
const SESSION_DAYS = 7

let account = null
const listeners = new Set()

export class AuthError extends Error {
  constructor(code, message) {
    super(message || code)
    this.code = code
  }
}

function baseUrl(path) {
  return new URL(path, document.baseURI).toString()
}

let accountsCache = null
async function loadAccounts() {
  if (accountsCache) return accountsCache
  const res = await fetch(baseUrl('secure/accounts.json'), { cache: 'no-store' })
  if (!res.ok) throw new AuthError('unavailable', 'The account directory could not be loaded.')
  accountsCache = await res.json()
  return accountsCache
}

async function loadBundles(names) {
  const out = {}
  await Promise.all(
    names.map(async (name) => {
      const res = await fetch(baseUrl(`secure/${name}.json`), { cache: 'no-store' })
      if (!res.ok) throw new AuthError('unavailable', `Data bundle ${name} could not be loaded.`)
      out[name] = await res.json()
    }),
  )
  return out
}

function persist(payload) {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(payload))
  } catch {
    /* private mode: the session then lives in memory only */
  }
}

function readPersisted() {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed.expiresAt || Date.parse(parsed.expiresAt) < Date.now()) return null
    return parsed
  } catch {
    return null
  }
}

function profileOf(record) {
  return {
    email: record.email,
    nameEn: record.nameEn,
    nameAr: record.nameAr,
    jobTitleEn: record.jobTitleEn || '',
    jobTitleAr: record.jobTitleAr || '',
    roleIds: record.roleIds || [],
    permissions: record.permissions || [],
    scopeId: record.scopeId || 'tenant',
    scopeLabelEn: record.scopeLabelEn || 'Whole organisation',
    scopeLabelAr: record.scopeLabelAr || 'المؤسسة بالكامل',
    branchIds: record.branchIds || null,
    isOwner: Boolean(record.isOwner),
  }
}

function announce() {
  for (const fn of listeners) {
    try {
      fn(account)
    } catch {
      /* ignore */
    }
  }
}

export function getAccount() {
  return account
}

export function onSessionChange(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** Restore a stored session after a reload. */
export async function restore() {
  const saved = readPersisted()
  if (!saved) return null
  try {
    const bundles = await loadBundles(Object.keys(saved.keys))
    const keys = {}
    for (const [name, b64] of Object.entries(saved.keys)) keys[name] = await importKey(b64)
    await unlock({ bundles, keys, branchIds: saved.profile.branchIds })
    account = saved.profile
    announce()
    return account
  } catch {
    clear()
    return null
  }
}

export async function signIn(email, password) {
  const accounts = await loadAccounts()
  const record = accounts.find((a) => String(a.email).toLowerCase() === String(email || '').trim().toLowerCase())
  if (!record) {
    await new Promise((r) => setTimeout(r, 250))
    throw new AuthError('credentials', 'That email and password do not match an account.')
  }
  if (record.status !== 'active') {
    throw new AuthError('inactive', 'This account is not active. Ask a tenant administrator to restore it.')
  }
  const kek = await deriveKek(password, record.salt)
  const keys = {}
  try {
    for (const [name, wrapped] of Object.entries(record.wrapped || {})) {
      keys[name] = await unwrapKey(kek, wrapped)
    }
  } catch {
    throw new AuthError('credentials', 'That email and password do not match an account.')
  }
  const bundles = await loadBundles(Object.keys(keys))
  await unlock({ bundles, keys, branchIds: record.branchIds || null })
  const keysB64 = {}
  for (const [name, key] of Object.entries(keys)) keysB64[name] = await exportKey(key)
  account = profileOf(record)
  persist({
    keys: keysB64,
    profile: account,
    expiresAt: new Date(Date.now() + SESSION_DAYS * 864e5).toISOString(),
  })
  announce()
  return account
}

export function clear() {
  try {
    localStorage.removeItem(SESSION_KEY)
  } catch {
    /* ignore */
  }
  account = null
  clearData()
  announce()
}

export function signOut() {
  clear()
}

export function isSignedIn() {
  return Boolean(account)
}

/**
 * Local data store.
 *
 * Rows come from encrypted bundles that the session unlocks after sign-in.
 * Reads are filtered by the signed-in account's branch scope before anything
 * reaches a screen, so a branch manager never holds another branch's numbers in
 * memory. Writes are kept in a local overlay so the app stays usable without a
 * server; they are marked as demo edits in the UI.
 */

import { decryptJson } from './crypto'
import { backendEnabled, backendUpsert, backendDelete } from './backend'

const WRITES_KEY = 'pvm.writes.v3'
const LIST_DEFAULT_LIMIT = 1000

/** Collections whose rows are branch data and must respect the account scope. */
export const BRANCH_SCOPED = new Set([
  'branch_metrics',
  'financial_entries',
  'operational_entries',
  'budget_lines',
  'budget_revisions',
  'action_plans',
  'tasks',
  'decision_briefs',
  'audit_events',
  'copilot_conversations',
  'copilot_ledger',
  'ai_usage',
])

let rows = {}          // collection -> array of plain rows
let scope = null       // Set of branch ids, or null for the whole tenant
let writes = loadWrites()
let version = 0        // bumped on every change so hooks re-read
const listeners = new Map()

/**
 * Save state per document.
 *
 * The browser's copy of a row is an optimistic edit, never proof that the
 * server accepted it. Every write keeps its real state here until the server
 * answers, so a screen can say "saved" only after a confirmed response and
 * "not saved" when it failed. Failed writes keep the user's input and carry
 * the call that can be retried.
 */
const SAVE_TIMEOUT_MS = 20000
const saves = new Map() // `${collection}:${id}` -> { collection, id, state, reason, at, retry }
const saveListeners = new Set()

const saveKey = (collection, id) => `${collection}:${id}`

function emitSaves() {
  for (const fn of saveListeners) { try { fn() } catch { /* a listener must not break the write */ } }
}

/** Fires once per confirmed save, so a screen can clear a stale "not saved". */
const savedListeners = new Set()
export function subscribeSaved(cb) {
  savedListeners.add(cb)
  return { unsubscribe: () => savedListeners.delete(cb) }
}

export function subscribeSaves(cb) {
  saveListeners.add(cb)
  return { unsubscribe: () => saveListeners.delete(cb) }
}

/** Every write that has not reached the server yet. */
export function saveSnapshot() {
  return [...saves.values()].map(({ collection, id, state, reason, at }) => ({ collection, id, state, reason, at }))
}

export function failedSaves() {
  return [...saves.entries()].filter(([, s]) => s.state === 'failed')
}

export function pendingSaves() {
  return [...saves.values()].filter((s) => s.state === 'saving')
}

/** Re-send one failed write. Safe to repeat: the same document id is upserted. */
export function retrySave(key) {
  const entry = saves.get(key)
  if (!entry || !entry.retry) return Promise.resolve({ ok: false, reason: 'unknown' })
  return entry.retry()
}

export function retryAllSaves() {
  return Promise.all(failedSaves().map(([key]) => retrySave(key)))
}

/** Stop showing a failed write. The local copy stays until the next hydrate. */
export function dismissSave(key) {
  saves.delete(key)
  emitSaves()
}

function setSave(collection, id, state, reason, retry) {
  const key = saveKey(collection, id)
  if (state === 'saved') {
    saves.delete(key)
    emitSaves()
    for (const fn of savedListeners) { try { fn({ collection, id }) } catch { /* ignore */ } }
    return
  }
  saves.set(key, { collection, id, state, reason: reason || null, at: Date.now(), retry: retry || null })
  emitSaves()
}

/** Which of the states a failed call is: the message the user will see depends on it. */
export function classifySaveError(err) {
  const code = String((err && (err.code ?? err.status)) ?? '')
  const message = String((err && (err.message || err.error_description || err.error)) || '')
  if (code === 'TIMEOUT') return 'timeout'
  if (code === '401' || code === 'PGRST301' || /jwt|token.*expir|invalid authentication|not signed in/i.test(message)) return 'auth'
  // The role guards refuse by name, and the person needs to know which rule
  // stopped the write rather than a generic "not saved".
  if (/ROLE_CHANGE_REQUIRES_ADMIN/.test(message)) return 'roleAdmin'
  if (/UNKNOWN_ROLE/.test(message)) return 'roleUnknown'
  if (code === '42501' || /row-level security|permission denied/i.test(message)) return 'permission'
  if (code === '23505' || /duplicate key|already exists/i.test(message)) return 'conflict'
  if (code === '23502' || code === '23514' || code === '22P02' || /violates not-null|violates check|invalid input syntax/i.test(message)) return 'validation'
  if (/failed to fetch|networkerror|network request failed|load failed|econnrefused|enotfound/i.test(message)) return 'network'
  return 'unknown'
}

/** A write that never answers is a failure, not a permanent "saving". */
function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    let settled = false
    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      const err = new Error('TIMEOUT')
      err.code = 'TIMEOUT'
      reject(err)
    }, ms)
    Promise.resolve(promise).then(
      (value) => { if (!settled) { settled = true; clearTimeout(timer); resolve(value) } },
      (err) => { if (!settled) { settled = true; clearTimeout(timer); reject(err) } },
    )
  })
}

/** Carry the save promise on the row without letting it reach a stored payload. */
function withSave(row, promise) {
  if (row && typeof row === 'object') {
    try { Object.defineProperty(row, '__save', { value: promise, enumerable: false, configurable: true }) } catch { /* frozen row */ }
  }
  return row
}

/**
 * Resolve the real outcome of a row this module returned.
 *
 * db.* wraps these in async helpers, so the caller may hold a promise for the
 * row rather than the row itself: accept both, or a real failure would read as
 * "nothing to wait for".
 */
export async function saveOutcome(rowOrPromise) {
  const row = await rowOrPromise
  const promise = row && row.__save
  if (!promise) return { ok: true, skipped: true }
  return promise
}

function loadWrites() {
  try {
    const raw = localStorage.getItem(WRITES_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

function persistWrites() {
  try {
    localStorage.setItem(WRITES_KEY, JSON.stringify(writes))
  } catch {
    /* storage full or blocked: the session keeps working in memory */
  }
}

function emit(collection) {
  version += 1
  const set = listeners.get(collection)
  if (set) for (const fn of set) { try { fn(collection) } catch { /* ignore */ } }
  const all = listeners.get('*')
  if (all) for (const fn of all) { try { fn(collection) } catch { /* ignore */ } }
}

function normalize(list) {
  return (list || []).map((r) => (r && r.data ? { id: r.id, ...r.data } : r))
}

/** Load one decrypted bundle into memory. Later bundles win on the same collection. */
export function ingest(collections) {
  for (const [name, list] of Object.entries(collections || {})) {
    rows[name] = normalize(list)
  }
  version += 1
  for (const key of listeners.keys()) if (key !== '*') emit(key)
}

/** Set the branch scope for reads. null = whole tenant. */
export function setScope(branchIds) {
  scope = branchIds ? new Set(branchIds) : null
  version += 1
  emit('*')
}

export function clearData() {
  rows = {}
  scope = null
  version += 1
  emit('*')
}

export function getVersion() {
  return version
}

function inScope(row) {
  if (!scope) return true
  const b = row && (row.branchId || row.scopeBranchId)
  if (!b) return true // tenant-wide rows stay visible
  return scope.has(b)
}

function matchValue(value, cond) {
  if (cond && typeof cond === 'object' && !Array.isArray(cond)) {
    for (const [op, operand] of Object.entries(cond)) {
      if (op === 'gte' && !(value >= operand)) return false
      if (op === 'gt' && !(value > operand)) return false
      if (op === 'lte' && !(value <= operand)) return false
      if (op === 'lt' && !(value < operand)) return false
      if (op === 'ne' && value === operand) return false
      if (op === 'in' && !operand.includes(value)) return false
      if (op === 'between' && !(value >= operand[0] && value <= operand[1])) return false
    }
    return true
  }
  if (Array.isArray(value) && !Array.isArray(cond)) return value.includes(cond)
  return value === cond
}

function matches(row, filters) {
  for (const [key, cond] of Object.entries(filters || {})) {
    if (!matchValue(row[key], cond)) return false
  }
  return true
}

function sortRows(list, order) {
  if (!order) return list
  const desc = order.startsWith('-')
  const field = desc ? order.slice(1) : order
  return [...list].sort((a, b) => {
    const x = a[field], y = b[field]
    if (x == null) return 1
    if (y == null) return -1
    if (typeof x === 'number' && typeof y === 'number') return desc ? y - x : x - y
    return desc ? String(y).localeCompare(String(x)) : String(x).localeCompare(String(y))
  })
}

function applyWrites(collection, list) {
  const patch = writes[collection]
  if (!patch) return list
  const byId = new Map(list.map((r) => [r.id, r]))
  for (const [id, entry] of Object.entries(patch)) {
    if (entry.deleted) { byId.delete(id); continue }
    const base = byId.get(id) || {}
    byId.set(id, { ...base, ...entry.data, id })
  }
  return [...byId.values()]
}

/** All rows of a collection this account may see (unfiltered by the caller). */
export function all(collection) {
  const list = rows[collection] || []
  return applyWrites(collection, list).filter(inScope)
}

export function select(collection, filters = {}, options = {}) {
  const limit = options.limit ?? LIST_DEFAULT_LIMIT
  let list = sortRows(all(collection).filter((r) => matches(r, filters)), options.order)
  if (options.offset) list = list.slice(options.offset)
  if (limit && limit > 0) list = list.slice(0, limit)
  return list.map((r) => ({ ...r }))
}

export function get(collection, id) {
  const found = all(collection).find((r) => r.id === id)
  return found ? { ...found } : null
}

export function count(collection, filters = {}) {
  return all(collection).filter((r) => matches(r, filters)).length
}

export function groupBy(collection, field, filters = {}) {
  const out = {}
  for (const row of all(collection).filter((r) => matches(r, filters))) {
    const key = row[field] ?? ''
    out[key] = (out[key] || 0) + 1
  }
  return out
}

function write(collection, id, entry) {
  writes[collection] = writes[collection] || {}
  // Bookkeeping keys (the server row id) never travel into stored payloads.
  if (entry && entry.data && typeof entry.data === 'object') {
    const clean = {}
    for (const [k, v] of Object.entries(entry.data)) if (!k.startsWith('__')) clean[k] = v
    entry = { ...entry, data: clean }
  }
  writes[collection][id] = entry
  persistWrites()
  emit(collection)

  // A build without a server keeps its edits locally and says so; there is no
  // server answer to wait for, so it is not reported as a failed save.
  if (!backendEnabled) return Promise.resolve({ ok: true, local: true })

  const docScope = { branchId: entry?.data?.branchId || entry?.data?.scopeBranchId || null }
  const send = () => {
    setSave(collection, id, 'saving')
    const call = entry.deleted
      ? backendDelete(collection, id)
      : backendUpsert(collection, id, entry.data, docScope)
    return withTimeout(call, SAVE_TIMEOUT_MS).then(
      () => {
        setSave(collection, id, 'saved')
        return { ok: true }
      },
      (err) => {
        const reason = classifySaveError(err)
        // The failed write stays here with its own call, so a retry re-sends the
        // same document id: an upsert, never a second row.
        setSave(collection, id, 'failed', reason, send)
        return { ok: false, reason }
      },
    )
  }
  return send()
}

function pruneConfirmedWrites(records) {
  const onServer = new Set()
  for (const rec of records || []) {
    if (rec && rec.collection && rec.doc_id != null) onServer.add(`${rec.collection}:${rec.doc_id}`)
  }
  let changed = false
  for (const [collection, docs] of Object.entries(writes)) {
    for (const id of Object.keys(docs)) {
      const state = saves.get(saveKey(collection, id))
      if (state && (state.state === 'failed' || state.state === 'saving')) continue
      if (!onServer.has(`${collection}:${id}`)) continue
      delete docs[id]
      changed = true
    }
    if (!Object.keys(docs).length) { delete writes[collection]; changed = true }
  }
  if (changed) persistWrites()
}

/** Replace the in-memory rows with everything the server returned for this account. */
export function hydrate(records) {
  const next = {}
  for (const rec of records || []) {
    // Seeded rows keep the original export shape: { id, data: {...fields}, createdAt }.
    // Rows written from the app are flat. Accept both.
    const payload = rec && rec.data && typeof rec.data === 'object' ? rec.data : {}
    const fields = payload.data && typeof payload.data === 'object' ? payload.data : payload
    // The row's primary key is kept on the object: a document written by a
    // company that had to take a company-qualified id still has to be
    // addressed by that exact key when it is handed to a database function.
    const row = { ...fields, id: rec?.doc_id, __rid: rec?.id }
    if (!row.id) continue
    if (!next[rec.collection]) next[rec.collection] = []
    next[rec.collection].push(row)
  }
  rows = next
  // A local edit that the server now holds is no longer a local edit: drop it so
  // it cannot shadow the server's row. Failed and still-pending writes stay, so
  // the user's unsaved input is never thrown away by a refresh.
  pruneConfirmedWrites(records)
  version += 1
  for (const name of Object.keys(next)) emit(name)
  emit('*')
  if (typeof window !== 'undefined') {
    window.__pvmStore = Object.fromEntries(Object.entries(next).map(([k, v]) => [k, v.length]))
  }
}

export function insert(collection, data, id) {
  const row = { ...data, id: id || data.id || `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}` }
  return withSave(row, write(collection, row.id, { data: row }))
}

export function update(collection, id, patch) {
  const existing = get(collection, id) || {}
  const next = { ...existing, ...patch, id }
  return withSave(next, write(collection, id, { data: next }))
}

export function upsert(collection, data, id) {
  const targetId = id || data.id
  return targetId && get(collection, targetId) ? update(collection, targetId, data) : insert(collection, data, targetId)
}

export function remove(collection, id) {
  return withSave({ id }, write(collection, id, { deleted: true }))
}

export function subscribe(collection, cb) {
  if (!listeners.has(collection)) listeners.set(collection, new Set())
  listeners.get(collection).add(cb)
  return { unsubscribe: () => listeners.get(collection)?.delete(cb) }
}

/** Drop local demo edits (Settings screen). */
export function resetWrites() {
  writes = {}
  persistWrites()
  emit('*')
}

export function writeCount() {
  return Object.values(writes).reduce((n, c) => n + Object.keys(c).length, 0)
}

/** Unlock and load: called once per sign-in by the session. */
export async function unlock({ bundles, keys, branchIds }) {
  clearData()
  for (const name of Object.keys(bundles)) {
    const key = keys[name]
    if (!key) continue
    const payload = await decryptJson(key, bundles[name])
    ingest(payload.collections || payload)
  }
  setScope(branchIds)
}

/**
 * Make an await on a write mean what it looks like.
 *
 * `insert`/`update`/`remove` answer immediately with the optimistic row; the
 * server's answer arrives on the row's save promise. A screen that awaited only
 * the row would carry on as if the server had accepted it, and could show
 * "saved" over a write the database refused. Every write through `db` settles
 * the real outcome first and throws a classified error when it failed, so the
 * success path after an await is a path the server confirmed.
 */
async function settled(row) {
  const outcome = await saveOutcome(row)
  if (outcome && outcome.ok === false) {
    const err = new Error(`SAVE_FAILED:${outcome.reason || 'unknown'}`)
    err.code = 'SAVE_FAILED'
    err.reason = outcome.reason || 'unknown'
    throw err
  }
  return row
}

/** Public API used by the app (kept in the shape the screens already call). */
export const db = {
  selectShared: async (c, f, o) => select(c, f, o),
  select: async (c, f, o) => select(c, f, o),
  selectAllShared: async (c, f, o) => select(c, f, { ...o, limit: 0 }),
  selectAll: async (c, f, o) => select(c, f, { ...o, limit: 0 }),
  getShared: async (c, id) => get(c, id),
  get: async (c, id) => get(c, id),
  countShared: async (c, f) => count(c, f),
  groupBy: async (c, field, f) => groupBy(c, field, f),
  insertShared: async (c, data, id) => settled(insert(c, data, id)),
  insert: async (c, data, id) => settled(insert(c, data, id)),
  insertManyShared: async (c, list) => Promise.all(list.map((r) => settled(insert(c, r)))),
  updateShared: async (c, id, patch) => settled(update(c, id, patch)),
  update: async (c, id, patch) => settled(update(c, id, patch)),
  upsertShared: async (c, data, id) => settled(upsert(c, data, id)),
  upsert: async (c, data, id) => settled(upsert(c, data, id)),
  deleteShared: async (c, id) => settled(remove(c, id)),
  delete: async (c, id) => settled(remove(c, id)),
  subscribeShared: (c, cb) => subscribe(c, cb),
  subscribe: (c, cb) => subscribe(c, cb),
}

export default db

/**
 * WebCrypto helpers.
 *
 * The published app is a static site, so there is no server to enforce access.
 * Instead every data bundle is encrypted at rest and each account carries its
 * own wrapped copy of the bundle keys, sealed with a key derived from its
 * password (PBKDF2-SHA256). A visitor who has the link but no password gets
 * ciphertext only, and a branch manager can decrypt only the branch bundle
 * their account was given. Nothing is readable by "just reading the files".
 */

const enc = new TextEncoder()
const dec = new TextDecoder()

export const PBKDF2_ITERATIONS = 210000

export function toB64(buf) {
  const bytes = new Uint8Array(buf)
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

export function fromB64(s) {
  const bin = atob(s)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

/** PBKDF2(password, salt) -> AES-GCM key used only to unwrap bundle keys. */
export async function deriveKek(password, saltB64) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: fromB64(saltB64), iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt'],
  )
}

/** Unwrap one bundle key. Throws if the password is wrong (GCM auth failure). */
export async function unwrapKey(kek, wrapped) {
  const raw = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(wrapped.iv) }, kek, fromB64(wrapped.ct))
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', true, ['decrypt'])
}

/** Decrypt a {iv, ct} payload into a JS value. */
export async function decryptJson(key, blob) {
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(blob.iv) }, key, fromB64(blob.ct))
  return JSON.parse(dec.decode(plain))
}

/** Export a bundle key so a refreshed tab can reopen the same session. */
export async function exportKey(key) {
  return toB64(await crypto.subtle.exportKey('raw', key))
}

export async function importKey(b64) {
  return crypto.subtle.importKey('raw', fromB64(b64), 'AES-GCM', true, ['decrypt'])
}

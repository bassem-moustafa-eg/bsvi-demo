/**
 * The company's own word for a branch, applied to every translated string.
 *
 * A sector row carries the words its company uses: branch/branches in English,
 * and their Arabic equivalents. When a sector says Outlet, no screen or menu
 * label should still say Branch, so the substitution happens once here instead
 * of in every screen. With no sector loaded, or a sector that uses the generic
 * words, the text comes back untouched.
 */
let terminology = null

export function setSectorWords(next) {
  terminology = next && typeof next === 'object' ? next : null
}

const capitalise = (word) => (word ? word[0].toUpperCase() + word.slice(1) : word)

export function sectorize(text, lang) {
  if (!text || typeof text !== 'string' || !terminology) return text
  const one = lang === 'ar' ? terminology.branchAr : terminology.branch
  const many = lang === 'ar' ? terminology.branchesAr : terminology.branches
  let out = text

  if (many && many.toLowerCase() !== (lang === 'ar' ? 'فروع' : 'branches')) {
    out = out.replace(lang === 'ar' ? /فروع/g : /\b(branches|Branches)\b/g, (m) =>
      lang === 'ar' ? many : m[0] === 'B' ? capitalise(many) : many.toLowerCase(),
    )
  }
  if (one && one.toLowerCase() !== (lang === 'ar' ? 'فرع' : 'branch')) {
    out = out.replace(lang === 'ar' ? /فرع/g : /\b(branch|Branch)\b/g, (m) =>
      lang === 'ar' ? one : m[0] === 'B' ? capitalise(one) : one.toLowerCase(),
    )
  }
  return out
}

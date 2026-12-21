/**
 * The one PDF export path.
 *
 * Every report hands this module the same document model, so a figure or a
 * label cannot differ between the screen and the file: the screen and the PDF
 * read the same computed sections. The PDF is a real A4 document with embedded
 * text (not a screenshot and not a print dialog), shaped for Arabic with the
 * bidi algorithm and presentation forms, and numbered page by page.
 */
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import fontkit from '@pdf-lib/fontkit'
import { ArabicShaper } from 'arabic-persian-reshaper'
import bidiFactory from 'bidi-js'

const bidi = bidiFactory()

const A4 = { w: 595.28, h: 841.89 }
const M = { top: 46, bottom: 44, left: 34, right: 34 }

const INK = rgb(0.06, 0.09, 0.16)
const SOFT = rgb(0.29, 0.33, 0.41)
const MUTED = rgb(0.45, 0.5, 0.57)
const TEAL = rgb(0.05, 0.49, 0.45)
const LINE = rgb(0.86, 0.89, 0.92)
const WASH = rgb(0.96, 0.97, 0.98)

/** Arabic in logical order → shaped, visually ordered glyph run. */
export function shapeRtl(text) {
  const src = String(text == null ? '' : text)
  if (!/[ء-ي]/.test(src)) return src
  const shaped = ArabicShaper.convertArabic(src)
  const embeddingLevels = bidi.getEmbeddingLevels(shaped, 'rtl')
  return bidi.getReorderedString(shaped, embeddingLevels, 0, shaped.length - 1)
}

const fmtMoney = (n, currency = 'EGP') => {
  if (n == null || n === '' || Number.isNaN(Number(n))) return '—'
  const v = Number(n)
  const abs = Math.abs(v)
  if (abs >= 1_000_000) return `${(v / 1_000_000).toLocaleString('en-US', { maximumFractionDigits: 2 })}m`
  return v.toLocaleString('en-US', { maximumFractionDigits: abs < 1000 ? 2 : 0 })
}

const fmtPct = (n) => (n == null || Number.isNaN(Number(n)) ? '—' : `${Number(n).toFixed(1)}%`)

// The bytes are cached, the embedded font is not: a font embedded in one
// document cannot be reused in another, and doing so silently maps glyphs to the
// wrong characters. Each export embeds its own copy from the same bytes.
let fontBytes = null
async function loadFonts(pdf) {
  if (!fontBytes) {
    const [regular, bold] = await Promise.all([
      fetch('./fonts/IBMPlexSansArabic-Regular.ttf').then((r) => r.arrayBuffer()),
      fetch('./fonts/IBMPlexSansArabic-SemiBold.ttf').then((r) => r.arrayBuffer()),
    ])
    fontBytes = { regular, bold }
  }
  const latin = await pdf.embedFont(StandardFonts.Helvetica)
  return {
    regular: await pdf.embedFont(fontBytes.regular.slice(0), { subset: true }),
    bold: await pdf.embedFont(fontBytes.bold.slice(0), { subset: true }),
    latin,
  }
}

/**
 * Render one report document.
 *
 * doc = { title:{en,ar}, company:{en,ar}, scope:{en,ar}, period, periodLabel,
 *         state, source:{en,ar}, generatedAt, currency,
 *         sections:[ {kind:'kpi', title:{en,ar}, items:[{label:{en,ar}, value, tone}]}
 *                  | {kind:'table', title:{en,ar}, columns:[{key,label:{en,ar},align,type}], rows:[{...}], note:{en,ar}}
 *                  | {kind:'text', title:{en,ar}, body:{en,ar}} ] }
 */
export async function renderReportPdf(doc, lang = 'ar') {
  const pdf = await PDFDocument.create()
  pdf.registerFontkit(fontkit)
  const fonts = await loadFonts(pdf)
  const rtl = lang === 'ar'
  const font = (bold) => (bold ? fonts.bold : fonts.regular)
  const t = (pair) => (pair && typeof pair === 'object' ? pair[lang] || pair.en || '' : String(pair || ''))
  const text = (value) => (rtl ? shapeRtl(value) : String(value == null ? '' : value))
  const width = (value, size, bold) => font(bold).widthOfTextAtSize(text(value), size)

  pdf.setTitle(t(doc.title))
  pdf.setAuthor(t(doc.company))
  pdf.setSubject(`${t(doc.title)} · ${doc.periodLabel || doc.period || ''}`)
  pdf.setCreator('PVM by BSVI Technology')

  const pages = []
  let page = null
  let y = 0

  const newPage = () => {
    page = pdf.addPage([A4.w, A4.h])
    pages.push(page)
    y = A4.h - M.top
    // running head on every page after the first
    if (pages.length > 1) {
      const head = `${t(doc.company)} · ${t(doc.title)}`
      page.drawText(text(head), { x: rtl ? A4.w - M.right - width(head, 8, false) : M.left, y: A4.h - M.top + 20, size: 8, font: font(false), color: MUTED })
      page.drawLine({ start: { x: M.left, y: A4.h - M.top + 14 }, end: { x: A4.w - M.right, y: A4.h - M.top + 14 }, thickness: 0.5, color: LINE })
      y = A4.h - M.top
    }
  }

  const ensure = (needed) => {
    if (!page || y - needed < M.bottom + 26) newPage()
  }

  const drawLine = (value, { size = 9.5, bold = false, color = INK, align = rtl ? 'right' : 'left', x, maxWidth } = {}) => {
    let out = String(value == null ? '' : value)
    const limit = maxWidth || A4.w - M.left - M.right
    let w = width(out, size, bold)
    if (w > limit) {
      while (out.length > 1 && w > limit) {
        out = out.slice(0, -1)
        w = width(`${out}…`, size, bold)
      }
      out = `${out}…`
      w = width(out, size, bold)
    }
    const left = align === 'right' ? (x == null ? A4.w - M.right : x) - w : x == null ? M.left : x
    page.drawText(text(out), { x: left, y, size, font: font(bold), color })
    return w
  }

  const drawCell = (value, rect, opts) => {
    let out = String(value == null ? '' : value)
    const limit = rect.w
    let w = width(out, opts.size, opts.bold)
    if (w > limit) {
      while (out.length > 1 && w > limit) {
        out = out.slice(0, -1)
        w = width(`${out}…`, opts.size, opts.bold)
      }
      out = `${out}…`
      w = width(out, opts.size, opts.bold)
    }
    const x = opts.align === 'right' ? rect.x + rect.w - w : rect.x
    page.drawText(text(out), { x, y: rect.y, size: opts.size, font: font(opts.bold), color: opts.color })
  }

  const stateLabel = () => {
    const map = {
      complete: { en: 'Complete', ar: 'مكتملة' },
      incomplete: { en: 'Incomplete', ar: 'غير مكتملة' },
      pending: { en: 'Waiting for approval', ar: 'تنتظر اعتمادًا' },
      none: { en: 'Not enough data', ar: 'لا توجد بيانات كافية' },
      scenario: { en: 'Calculated scenario', ar: 'سيناريو محسوب' },
    }
    return t(map[doc.state] || map.complete)
  }

  newPage()

  // ── title block ──────────────────────────────────────────────
  const title = t(doc.title)
  drawLine(title, { size: 17, bold: true, color: INK })
  y -= 16
  drawLine(t(doc.company), { size: 10, color: SOFTrgb() })
  y -= 13
  const meta = [
    `${t({ en: 'Period', ar: 'الفترة' })}: ${doc.periodLabel || doc.period || '—'}`,
    `${t({ en: 'Scope', ar: 'النطاق' })}: ${t(doc.scope) || '—'}`,
    `${t({ en: 'Data', ar: 'البيانات' })}: ${stateLabel()}`,
  ].join('   ·   ')
  drawLine(meta, { size: 8.5, color: MUTED })
  y -= 10
  page.drawLine({ start: { x: M.left, y }, end: { x: A4.w - M.right, y }, thickness: 1, color: TEAL })
  y -= 20

  // ── sections ─────────────────────────────────────────────────
  for (const section of doc.sections || []) {
    const heading = t(section.title)
    ensure(46)
    drawLine(heading, { size: 11.5, bold: true, color: INK })
    y -= 14

    if (section.kind === 'kpi') {
      const items = section.items || []
      const cols = Math.min(4, Math.max(1, items.length))
      const gap = 8
      const boxW = (A4.w - M.left - M.right - gap * (cols - 1)) / cols
      const boxH = 42
      for (let i = 0; i < items.length; i += cols) {
        const rowItems = items.slice(i, i + cols)
        ensure(boxH + 8)
        rowItems.forEach((item, idx) => {
          const bx = M.left + idx * (boxW + gap)
          page.drawRectangle({ x: bx, y: y - boxH, width: boxW, height: boxH, borderColor: LINE, borderWidth: 0.6, color: WASH })
          const label = t(item.label)
          drawCell(label, { x: bx + 6, y: y - 14, w: boxW - 12 }, { size: 7.5, bold: false, color: MUTED, align: rtl ? 'right' : 'left' })
          const value = item.value
          const tone = item.tone === 'neg' ? rgb(0.73, 0.11, 0.11) : item.tone === 'pos' ? TEAL : INK
          drawCell(value, { x: bx + 6, y: y - 30, w: boxW - 12 }, { size: 12, bold: true, color: tone, align: rtl ? 'right' : 'left' })
        })
        y -= boxH + 8
      }
      y -= 6
      continue
    }

    if (section.kind === 'text') {
      const body = t(section.body)
      const lines = wrapText(body, A4.w - M.left - M.right, 9.5, false)
      for (const line of lines) {
        ensure(14)
        drawLine(line, { size: 9.5, color: SOFT })
        y -= 12.5
      }
      y -= 6
      continue
    }

    if (section.kind === 'table') {
      const columns = section.columns || []
      const usable = A4.w - M.left - M.right
      const total = columns.reduce((a, c) => a + (c.width || 1), 0)
      const widths = columns.map((c) => ((c.width || 1) / total) * usable)
      const drawHead = () => {
        page.drawRectangle({ x: M.left, y: y - 16, width: usable, height: 16, color: WASH })
        let cx = rtl ? A4.w - M.right : M.left
        columns.forEach((col, idx) => {
          const w = widths[idx]
          const align = col.align || (rtl ? 'right' : 'left')
          drawCell(t(col.label), { x: rtl ? cx - w + 4 : cx + 4, y: y - 11.5, w: w - 8 }, { size: 7.8, bold: true, color: SOFT, align })
          cx += rtl ? -w : w
        })
        y -= 18
      }
      ensure(40)
      drawHead()
      for (const row of section.rows || []) {
        ensure(18)
        let cx = rtl ? A4.w - M.right : M.left
        columns.forEach((col, idx) => {
          const w = widths[idx]
          const raw = row[col.key]
          const value =
            col.type === 'money' ? fmtMoney(raw, doc.currency || 'EGP') : col.type === 'pct' ? fmtPct(raw) : raw == null || raw === '' ? '—' : raw
          const align = col.align || (col.type === 'money' || col.type === 'pct' ? (rtl ? 'left' : 'right') : rtl ? 'right' : 'left')
          const color = Number(raw) < 0 && (col.type === 'money' || col.type === 'pct') ? rgb(0.73, 0.11, 0.11) : INK
          drawCell(value, { x: rtl ? cx - w + 4 : cx + 4, y: y - 10.5, w: w - 8 }, { size: 8.2, bold: false, color, align })
          cx += rtl ? -w : w
        })
        y -= 14
        page.drawLine({ start: { x: M.left, y: y + 4 }, end: { x: A4.w - M.right, y: y + 4 }, thickness: 0.3, color: LINE })
      }
      if (section.note) {
        y -= 4
        const noteLines = wrapText(t(section.note), usable, 7.8, false)
        for (const line of noteLines) {
          ensure(12)
          drawLine(line, { size: 7.8, color: MUTED })
          y -= 10
        }
      }
      y -= 8
      continue
    }
  }

  // ── footers: source, data state, generated at, page x of y ───
  const total = pages.length
  pages.forEach((pg, idx) => {
    const footerY = M.bottom - 6
    pg.drawLine({ start: { x: M.left, y: footerY + 12 }, end: { x: A4.w - M.right, y: footerY + 12 }, thickness: 0.5, color: LINE })
    const left = `${t(doc.source) || 'PVM'} · ${stateLabel()}`
    const stamp = doc.generatedAt || new Date().toISOString().slice(0, 16).replace('T', ' ')
    const pageLabel = t({ en: `Page ${idx + 1} of ${total}`, ar: `صفحة ${idx + 1} من ${total}` })
    pg.drawText(text(left), { x: M.left, y: footerY, size: 7, font: font(false), color: MUTED })
    const pw = width(pageLabel, 7, false)
    pg.drawText(text(pageLabel), { x: rtl ? A4.w - M.right - pw : A4.w - M.right - pw, y: footerY, size: 7, font: font(false), color: MUTED })
    const sw = width(stamp, 7, false)
    pg.drawText(stamp, { x: rtl ? M.left + 0 : (A4.w - M.right - sw) / 1, y: footerY + 10, size: 6.5, font: font(false), color: MUTED })
  })

  return pdf.save()
}

function SOFTrgb() {
  return SOFT
}

function wrapText(body, maxWidth, size, bold) {
  const words = String(body || '').split(/\s+/)
  const lines = []
  let line = ''
  for (const word of words) {
    const next = line ? `${line} ${word}` : word
    // measure roughly: shaping keeps width close to the logical string length
    if (next.length * size * 0.52 > maxWidth && line) {
      lines.push(line)
      line = word
    } else line = next
  }
  if (line) lines.push(line)
  return lines.length ? lines : ['']
}

/** Download the produced bytes as a file the reader keeps. */
export function savePdf(bytes, filename) {
  const blob = new Blob([bytes], { type: 'application/pdf' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}

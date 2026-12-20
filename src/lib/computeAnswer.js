/**
 * The deterministic responder.
 *
 * When no language model answers, the assistant still answers: this file reads
 * the same data packet the model is given - the same month-source rows the
 * screens draw - and composes the answer from those figures. It never invents a
 * number and never recomputes one the screens show: every figure below is copied
 * from a row in the packet and formatted with the app's own formatters.
 *
 * Every answer carries kind 'computed' so the screen can say plainly that this
 * was computed from the data rather than written by a model.
 */

const L = {
  en: {
    weakest: (b, pct, month) => `${b} has the weakest margin in ${month}: ${pct}`,
    lossLine: (b, rev, dc, opex, loss) =>
      `Its revenue is ${rev}, direct cost ${dc} and operating cost ${opex}, which leaves a loss of ${loss}.`,
    profitLine: (b, rev, dc, opex, profit) =>
      `Its revenue is ${rev}, direct cost ${dc} and operating cost ${opex}, which leaves a profit of ${profit}.`,
    riskLine: (b, par, portfolio) => `Portfolio at risk over 30 days at ${b} is ${par} of a ${portfolio} portfolio.`,
    nextLines: (list) => (list.length ? `Next: ${list}.` : ''),
    riskHead: (b, par) => `Highest 30+ day portfolio at risk: ${b} at ${par}`,
    scope: (n) => `Figures cover ${n} branches in your scope.`,
    costHead: (n) => (n === 0 ? 'No branch has cost up and revenue down' : `Cost rose while revenue fell at ${n} branch${n === 1 ? '' : 'es'}`),
    costLine: (b, revPrev, revNow, costPrev, costNow, prev, month) =>
      `At ${b} revenue moved from ${revPrev} to ${revNow} while total cost moved from ${costPrev} to ${costNow} between ${prev} and ${month}.`,
    costNone: (month, prev) => `No branch in your scope has revenue down and cost up between ${prev} and ${month}.`,
    costNoPrev: () => 'The previous month is not in this packet, so there is nothing to compare against.',
    firstHead: (b, pct, result) => `Start with ${b}: margin ${pct}, ${result}`,
    firstLine: (b, month, k) =>
      `It has the lowest margin in ${month}${k ? ` and ${k} open action plan${k === 1 ? '' : 's'}` : ''}.`,
    compareHead: (a, b, month) => `${a} and ${b} in ${month}`,
    compareLine: (a, b, ra, rb) =>
      `Revenue: ${a} ${ra.rev}, ${b} ${rb.rev}. Margin: ${a} ${ra.margin}, ${b} ${rb.margin}. Profit: ${a} ${ra.profit}, ${b} ${rb.profit}.`,
    profit: (v) => `profit ${v}`,
    loss: (v) => `loss ${v}`,
  },
  ar: {
    weakest: (b, pct, month) => `أضعف هامش في {month} عند {b}: {pct}`
      .replaceAll('{month}', month).replaceAll('{b}', b).replaceAll('{pct}', pct),
    lossLine: (b, rev, dc, opex, loss) =>
      `إيراد {b} {rev}، والتكلفة المباشرة {dc}، ومصاريف التشغيل {opex}، والنتيجة خسارة {loss}.`
        .replaceAll('{b}', b).replaceAll('{rev}', rev).replaceAll('{dc}', dc).replaceAll('{opex}', opex).replaceAll('{loss}', loss),
    profitLine: (b, rev, dc, opex, profit) =>
      `إيراد {b} {rev}، والتكلفة المباشرة {dc}، ومصاريف التشغيل {opex}، والنتيجة ربح {profit}.`
        .replaceAll('{b}', b).replaceAll('{rev}', rev).replaceAll('{dc}', dc).replaceAll('{opex}', opex).replaceAll('{profit}', profit),
    riskLine: (b, par, portfolio) => `نسبة التعثر فوق 30 يومًا في {b} هي {par} من محفظة {portfolio}.`
      .replaceAll('{b}', b).replaceAll('{par}', par).replaceAll('{portfolio}', portfolio),
    nextLines: (list) => (list.length ? `بعده: ${list}.` : ''),
    riskHead: (b, par) => `أعلى تعثر فوق 30 يومًا: {b} عند {par}`.replaceAll('{b}', b).replaceAll('{par}', par),
    scope: (n) => `الأرقام تغطي {n} فرعًا داخل نطاقك.`.replaceAll('{n}', String(n)),
    costHead: (n) => {
      if (n === 0) return 'مفيش فرع زادت تكلفته وقل إيراده'
      const unit = n === 1 ? 'فرع واحد' : n === 2 ? 'فرعين' : n <= 10 ? `${n} فروع` : `${n} فرعًا`
      return `التكلفة زادت والإيراد قل في ${unit}`
    },
    costLine: (b, revPrev, revNow, costPrev, costNow, prev, month) =>
      `في {b} الإيراد انتقل من {rp} إلى {rn}، والتكلفة الكلية من {cp} إلى {cn}، بين {prev} و{month}.`
        .replaceAll('{b}', b).replaceAll('{rp}', revPrev).replaceAll('{rn}', revNow)
        .replaceAll('{cp}', costPrev).replaceAll('{cn}', costNow).replaceAll('{prev}', prev).replaceAll('{month}', month),
    costNone: (month, prev) => `مفيش فرع في نطاقك إيراده قل وتكلفته زادت بين {prev} و{month}.`
      .replaceAll('{prev}', prev).replaceAll('{month}', month),
    costNoPrev: () => 'الشهر السابق مش موجود في البيانات، فمفيش مقارنة.',
    firstHead: (b, pct, result) => `ابدأ بـ {b}: الهامش {pct}، والنتيجة {result}.`
      .replaceAll('{b}', b).replaceAll('{pct}', pct).replaceAll('{result}', result),
    firstLine: (b, month, k) =>
      `ده أقل هامش في {month}{k}.`
        .replaceAll('{month}', month)
        .replaceAll('{k}', k ? `، وعليه ${k} خطة عمل مفتوحة` : ''),
    compareHead: (a, b, month) => `مقارنة {a} و{b} في {month}`
      .replaceAll('{a}', a).replaceAll('{b}', b).replaceAll('{month}', month),
    compareLine: (a, b, ra, rb) =>
      `الإيراد: {a} {ra}، و{b} {rb}. الهامش: {a} {ma}، و{b} {mb}. الربح: {a} {pa}، و{b} {pb}.`
        .replaceAll('{a}', a).replaceAll('{b}', b)
        .replaceAll('{ra}', ra.rev).replaceAll('{rb}', rb.rev)
        .replaceAll('{ma}', ra.margin).replaceAll('{mb}', rb.margin)
        .replaceAll('{pa}', ra.profit).replaceAll('{pb}', rb.profit),
    profit: (v) => `ربح ${v}`,
    loss: (v) => `خسارة ${v}`,
  },
}


const LRI = '\u2066'
const PDI = '\u2069'
const MINUS = '\u2212'

/**
 * One formatter for every figure an answer shows, sentence and table alike.
 * The currency comes from the app's formatter (EGP / ج.م), a negative is written
 * once as a true minus, and the whole figure is isolated left-to-right so the
 * sign stays on the left of the number under RTL instead of drifting to the end.
 */
export function makeFigures(fmt, lang) {
  const iso = (text) => `${LRI}${text}${PDI}`
  const finite = (v) => Number.isFinite(+v)
  return {
    money: (v) => {
      if (!finite(v)) return '\u2014'
      const neg = +v < 0
      const body = fmt.money(Math.abs(+v))
      return iso(neg ? (lang === 'ar' ? `${MINUS}${body}` : `${MINUS}${body}`) : body)
    },
    pct: (v) => {
      if (!finite(v)) return '\u2014'
      const neg = +v < 0
      const body = fmt.pct(Math.abs(+v))
      return iso(neg ? `${MINUS}${body}` : body)
    },
  }
}

const hit = (q, words) => words.some((w) => q.includes(w))

/** Numbers a row actually carries, so an absent figure is never printed as zero. */
const has = (v) => Number.isFinite(+v)

export function computeAnswer({ question, packet, lang = 'en', fmt }) {
  if (!packet || !fmt) return null
  const rows = (packet.currentPeriod || []).filter((r) => has(r.marginPct) || has(r.profit))
  if (!rows.length) return null
  const ar = lang === 'ar'
  const t = ar ? L.ar : L.en
  const q = String(question || '').toLowerCase()
  const month = fmt.monthLabel(packet.period)
  const prevMonth = packet.previousPeriod ? fmt.monthLabel(packet.previousPeriod) : ''
  const figs = makeFigures(fmt, lang)
  const money = figs.money
  const pct = figs.pct
  const byMargin = [...rows].sort((a, b) => (+a.marginPct ?? 0) - (+b.marginPct ?? 0))
  const byPar = [...rows].filter((r) => has(r.par30Pct)).sort((a, b) => +b.par30Pct - +a.par30Pct)
  const worst = byMargin[0]
  const plansFor = (id) =>
    (packet.actionPlans || []).filter((p) => p.branchId === id && /open|progress|planned|مفتوح/i.test(String(p.status || ''))).length

  const resultWord = (r) => (has(r.profit) && +r.profit < 0 ? t.loss(money(Math.abs(+r.profit))) : t.profit(money(r.profit)))

  // ── 1. weakest margin, and why ────────────────────────────────────────────
  if (hit(q, ['هامش', 'margin']) && (hit(q, ['أضعف', 'أقل', 'ادنى', 'أدنى', 'weakest', 'lowest', 'worst']) || hit(q, ['ليه', 'لماذا', 'why']))) {
    const line = has(worst.profit) && +worst.profit < 0
      ? t.lossLine(worst.branch, money(worst.revenue), money(worst.directCost), money(worst.opex), money(Math.abs(+worst.profit)))
      : t.profitLine(worst.branch, money(worst.revenue), money(worst.directCost), money(worst.opex), money(worst.profit))
    const tail = [
      has(worst.par30Pct) ? (ar
        ? `نسبة التعثر فوق 30 يومًا ${pct(worst.par30Pct)} ومعدل التحصيل ${pct(worst.collectionRatePct)}.`
        : `Portfolio at risk over 30 days is ${pct(worst.par30Pct)} and collection is ${pct(worst.collectionRatePct)}.`) : '',
      has(worst.source) ? (ar ? `المصدر: ${worst.source === 'approved entries' ? 'قيود معتمدة' : 'تاريخ مستورد'}.` : `Source: ${worst.source}.`) : '',
    ].filter(Boolean).join(' ')
    return {
      kind: 'computed',
      headline: t.weakest(worst.branch, pct(worst.marginPct), month),
      why: `${line} ${tail}`.trim(),
      rows: byMargin.slice(0, 3),
    }
  }

  // A comparison question names two branches or says compare: decide that before the keyword classes.
  const isCompare = hit(q, ['قارن', 'مقارنة', 'compare', 'versus']) || /\bvs\b/.test(q)
  if (isCompare) {
    const named0 = (packet.branches || [])
      .map((b) => (rows.find((r) => r.branchId === b.id) && q.includes(String(b.name || '').toLowerCase()) ? rows.find((r) => r.branchId === b.id) : null))
      .filter(Boolean)
    const pair0 = named0.length >= 2 ? named0.slice(0, 2) : [named0[0] || worst, byMargin.find((r) => r.branchId !== (named0[0] || worst).branchId)]
    const [a0, b0] = pair0
    if (a0 && b0) {
      const sh0 = (r) => ({ rev: money(r.revenue), margin: pct(r.marginPct), profit: resultWord(r) })
      return { kind: 'computed', headline: t.compareHead(a0.branch, b0.branch, month), why: t.compareLine(a0.branch, b0.branch, sh0(a0), sh0(b0)), rows: [a0, b0] }
    }
  }

  // ── 2. branches at risk ───────────────────────────────────────────────────
  if (hit(q, ['مخاطر', 'متعثر', 'تعثر', 'risk', '30']) || /\bpar\b/.test(q)) {
    const top = byPar.slice(0, 3)
    if (!top.length) return null
    const rest = top.slice(1).map((r) => `${r.branch} ${pct(r.par30Pct)}`)
    return {
      kind: 'computed',
      headline: t.riskHead(top[0].branch, pct(top[0].par30Pct)),
      why: `${t.riskLine(top[0].branch, pct(top[0].par30Pct), money(top[0].portfolio))} ${t.nextLines(rest.join(ar ? '، و' : ', '))} ${t.scope(rows.length)}`.trim(),
      rows: top,
    }
  }

  // ── 3. cost rising faster than revenue ────────────────────────────────────
  if (hit(q, ['تكلفة', 'مصاريف', 'cost', 'expense'])) {
    const prev = packet.previousPeriodRows || []
    if (!prev.length) {
      return { kind: 'computed', headline: t.costHead(0), why: t.costNoPrev(), rows: [] }
    }
    const prevById = new Map(prev.map((r) => [r.branchId, r]))
    const moved = rows
      .map((r) => {
        const p = prevById.get(r.branchId)
        if (!p || !has(r.revenue) || !has(p.revenue)) return null
        const costNow = (has(r.directCost) ? +r.directCost : 0) + (has(r.opex) ? +r.opex : 0)
        const costPrev = (has(p.directCost) ? +p.directCost : 0) + (has(p.opex) ? +p.opex : 0)
        if (!(+r.revenue < +p.revenue && costNow > costPrev)) return null
        return { row: r, p, costNow, costPrev }
      })
      .filter(Boolean)
    if (!moved.length) {
      return { kind: 'computed', headline: t.costHead(0), why: t.costNone(month, prevMonth), rows: [] }
    }
    const first = moved[0]
    return {
      kind: 'computed',
      headline: t.costHead(moved.length),
      why: t.costLine(
        first.row.branch,
        money(first.p.revenue),
        money(first.row.revenue),
        money(first.costPrev),
        money(first.costNow),
        prevMonth,
        month,
      ),
      rows: moved.slice(0, 3).map((m) => m.row),
    }
  }

  // ── 4. what to fix first ──────────────────────────────────────────────────
  if (hit(q, ['أبدأ', 'ابدأ', 'أول', 'اول', 'أصلح', 'first', 'start', 'fix', 'priorit'])) {
    const k = plansFor(worst.branchId)
    return {
      kind: 'computed',
      headline: t.firstHead(worst.branch, pct(worst.marginPct), resultWord(worst)),
      why: `${t.firstLine(worst.branch, month, k)} ${ar
        ? `بعده ${byMargin[1] ? byMargin[1].branch : '—'} بهامش ${byMargin[1] ? pct(byMargin[1].marginPct) : '—'}، ثم ${byMargin[2] ? byMargin[2].branch : '—'} بهامش ${byMargin[2] ? pct(byMargin[2].marginPct) : '—'}.`
        : `Next: ${byMargin[1] ? `${byMargin[1].branch} at ${pct(byMargin[1].marginPct)}` : '—'}, then ${byMargin[2] ? `${byMargin[2].branch} at ${pct(byMargin[2].marginPct)}` : '—'}.`}`,
      rows: byMargin.slice(0, 3),
    }
  }

  // ── 5. a branch comparison ────────────────────────────────────────────────
  const named = (packet.branches || [])
    .map((b) => {
      const row = rows.find((r) => r.branchId === b.id)
      return row && q.includes(String(b.name || '').toLowerCase()) ? row : null
    })
    .filter(Boolean)
  if (named.length >= 2 || hit(q, ['قارن', 'مقارنة', 'compare', 'versus', 'vs'])) {
    const pair = named.length >= 2 ? named.slice(0, 2) : [named[0] || worst, byMargin[1] || byMargin[0]]
    const [a, b] = pair
    if (a && b && a.branchId !== b.branchId) {
      const sh = (r) => ({ rev: money(r.revenue), margin: pct(r.marginPct), profit: resultWord(r) })
      return {
        kind: 'computed',
        headline: t.compareHead(a.branch, b.branch, month),
        why: t.compareLine(a.branch, b.branch, sh(a), sh(b)),
        rows: [a, b],
      }
    }
  }

  return null
}

export default computeAnswer

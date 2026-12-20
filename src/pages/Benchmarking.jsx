import React, { useMemo, useState } from 'react'
import { Award, Scale } from 'lucide-react'
import { Badge, Empty, Grid, Kpi, PageIntro, Panel } from '../components/Ui'
import { NoAccess, Notice } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { intelCopy } from '../i18n/intelCopy'
import { useGovernance } from '../data/GovernanceProvider'
import { useData } from '../data/DataProvider'
import { branchRollup, prevMonth, summarise } from '../data/analytics'
import { benchmarkRows, comparability, portfolioPerStaff } from '../data/decision'
import { metricValue } from '../data/sectorAnalytics'
import { peerPosition } from '../data/peers'
import { useSector } from '../data/SectorProvider'

// The comparability rule is the same for every sector, but the words that
// describe it are not: a restaurant is compared on covers per team member, not
// on loan book per officer.
const SECTOR_COPY = {
  en: {
    sub: 'Each outlet against peers that are genuinely comparable: similar covers per team member, similar age. A flat ranking of incomparable outlets is not benchmarking.',
    peer: 'Peers are chosen by covers per team member (within 1.6x) and opening year (within 6 years). An outlet with fewer than two peers is reported as insufficient rather than scored against the rest.',
    size: 'covers per team member too different to compare',
  },
  ar: {
    sub: 'كل فرع مقابل أقران قابلين للمقارنة فعلًا: عدد كوفرات مشابه لكل فرد في الفريق، وعمر قريب. ترتيب الفروع غير المتكافئة ليس مقارنة معيارية.',
    peer: 'بيتم اختيار الأقران بعدد الكوفرات لكل فرد في الفريق (في حدود ١٫٦ مرة) وسنة الافتتاح (في حدود ٦ سنوات). والفرع اللي أقل من قرينين بيظهر «غير كافٍ» بدل ما يتقيّم مقابل الباقي.',
    size: 'عدد الكوفرات لكل فرد مختلف بما لا يسمح بالمقارنة',
  },
}

const makeT = (lang) => (key, vars) => {
  const raw = intelCopy[lang]?.[key] ?? intelCopy.en[key] ?? key
  if (!vars) return raw
  return String(raw).replace(/\{(\w+)\}/g, (_, k) => (vars[k] != null ? vars[k] : `{${k}}`))
}

export default function Benchmarking() {
  const { lang, fmt, pick } = useLocale()
  const dxBase = makeT(lang)
  const { sector } = useSector()
  const microfinance = !sector || sector.id === 'microfinance'
  const sectorCopy = SECTOR_COPY[lang] || SECTOR_COPY.en
  const dx = (key, vars) => {
    if (!microfinance) {
      if (key === 'dx.bm.sub') return sectorCopy.sub
      if (key === 'dx.bm.peer') return sectorCopy.peer
      if (key === 'dx.bm.reason.size') return sectorCopy.size
    }
    return dxBase(key, vars)
  }
  const { branches, metrics, months, month, setMonth, loading } = useData()
  const { visibleBranchIds } = useGovernance()
  const [selectedId, setSelectedId] = useState('')

  const model = useMemo(() => {
    if (!month) return null
    const reach = new Set(visibleBranchIds || [])
    const scoped = (branches || []).filter((b) => reach.has(b.id))
    const rows = branchRollup(scoped, metrics, month)
    const prevKey = prevMonth(month)
    const prevRows = months.includes(prevKey) ? branchRollup(scoped, metrics, prevKey) : []
    return { rows: benchmarkRows(rows), group: summarise(rows), prevRows }
  }, [branches, metrics, month, months, visibleBranchIds])

  // Peer position inside the company, metric by metric: each branch percentile
  // against the other branches that reported the same metric, and the gap to the
  // sector own target. A branch alone on a metric carries no percentile.
  const peers = useMemo(
    () => peerPosition(model?.rows || [], sector?.metrics || [], (branch, id) => metricValue(branch, id)),
    [model, sector],
  )
  const [peerMetric, setPeerMetric] = useState('')
  const peer = peers.find((p) => p.metric.id === peerMetric) || peers[0] || null
  // A percentage carries one decimal and a percent sign; a count or an amount
  // is shown as a plain number, so a headcount never reads as 12.0.
  const fmtMetric = (v) =>
    peer && peer.metric.unit === 'percent' ? `${fmt.num1(v)}%` : fmt.num(v)

  const canView = (visibleBranchIds || []).length > 0
  if (!canView) {
    return (
      <div className="rise">
        <PageIntro title={dx('dx.bm.title')} subtitle={dx('dx.bm.sub')} />
        <NoAccess title={dx('dx.noAccess')} hint={dx('dx.noAccessHint')} />
      </div>
    )
  }
  if (loading || !model) return <Empty title={dx('dx.noData')} />
  if (!model.rows.length) {
    return (
      <div className="rise">
        <PageIntro title={dx('dx.bm.title')} subtitle={dx('dx.bm.sub')} />
        <Panel title={dx('dx.bm.title')}>
          <Empty title={dx('dx.bm.empty')} />
        </Panel>
      </div>
    )
  }

  const rows = [...model.rows].sort((a, b) => (b.margin || 0) - (a.margin || 0))
  const candidates = model.rows.filter((r) => r.bestPractice)
  const comparableCount = model.rows.filter((r) => !r.insufficient).length
  const current = rows.find((r) => r.id === selectedId) || rows[0] || null

  const reasonFor = (row) => {
    const others = model.rows.filter((o) => o.id !== row.id)
    if (!others.length) return 'missing'
    if (!portfolioPerStaff(row)) return 'staff'
    const tested = others.map((o) => comparability(row, o)).find((c) => !c.ok)
    return tested ? tested.reason : 'size'
  }

  return (
    <div className="rise">
      <PageIntro title={dx('dx.bm.title')} subtitle={dx('dx.bm.sub')}>
        <select className="input" value={month} onChange={(e) => setMonth(e.target.value)} aria-label={dx('dx.period')}>
          {months.map((m) => (
            <option key={m} value={m}>
              {fmt.monthLabel(m)}
            </option>
          ))}
        </select>
      </PageIntro>

      <Notice tone="info" className="mb-3">
        {dx('dx.bm.notice')}
      </Notice>

      <Grid cols={4}>
        <Kpi label={dx('dx.bm.colBranch')} value={fmt.num(model.rows.length)} hint={dx('dx.scope')} tone="teal" />
        <Kpi label={dx('dx.bm.colPeers')} value={fmt.num(comparableCount)} hint={dx('dx.bm.insufficient')} tone={comparableCount ? 'info' : 'warn'} />
        <Kpi label={dx('dx.bm.bestPractice')} value={fmt.num(candidates.length)} tone={candidates.length ? 'pos' : 'neutral'} />
        <Kpi
          label={dx('dx.scn.profit')}
          value={fmt.moneyCompact(model.group.profit)}
          hint={dx('dx.period')}
          tone={model.group.profit >= 0 ? 'pos' : 'neg'}
        />
      </Grid>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-3 mt-3">
        <Panel className="lg:col-span-3" title={dx('dx.bm.title')} hint={fmt.monthLabel(month)} bodyClass="!p-0">
          <div className="tbl-scroll">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{dx('dx.bm.colBranch')}</th>
                  <th className="text-end">{dx('dx.bm.colPeers')}</th>
                  <th className="text-end">{dx('dx.bm.colMargin')}</th>
                  <th className="text-end">{dx('dx.bm.colPeerMargin')}</th>
                  <th className="text-end">{dx('dx.bm.colGap')}</th>
                  <th className="text-end">{dx('dx.bm.colCollection')}</th>
                  <th className="text-end">{dx('dx.bm.colPar')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr
                    key={r.id}
                    data-clickable="true"
                    onClick={() => setSelectedId(r.id)}
                    className={current && current.id === r.id ? 'bg-[var(--teal-soft)]' : ''}
                  >
                    <td>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-medium text-[var(--ink)] max-w-[150px] truncate">{pick(r, 'name')}</span>
                        {r.insufficient ? <Badge tone="warn">{dx('dx.bm.insufficient')}</Badge> : null}
                        {r.bestPractice ? <Badge tone="pos">{dx('dx.bm.bestPractice')}</Badge> : null}
                      </div>
                    </td>
                    <td className="text-end num text-[var(--muted)]">{r.insufficient ? '—' : fmt.num(r.peerCount)}</td>
                    <td className="text-end num">{fmt.pct(r.margin)}</td>
                    <td className="text-end num text-[var(--muted)]">
                      {r.peerMedians.margin == null ? '—' : fmt.pct(r.peerMedians.margin)}
                    </td>
                    <td className={`text-end num ${r.gaps.margin == null ? '' : r.gaps.margin < 0 ? 'text-[#b91c1c]' : 'text-[#0a7a54]'}`}>
                      {r.gaps.margin == null ? '—' : `${r.gaps.margin > 0 ? '+' : ''}${fmt.num1(r.gaps.margin)}`}
                    </td>
                    <td className={`text-end num ${r.collectionRate < 90 ? 'text-[#b91c1c]' : ''}`}>{fmt.pct(r.collectionRate)}</td>
                    <td className={`text-end num ${r.par30 > 8 ? 'text-[#b91c1c]' : ''}`}>{fmt.pct(r.par30)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <div className="lg:col-span-2 space-y-3">
          <Panel title={dx('dx.bm.context')} hint={current ? pick(current, 'name') : ''}>
            {current ? (
              <>
                {current.insufficient ? (
                  <>
                    <Badge tone="warn">{dx('dx.bm.insufficient')}</Badge>
                    <p className="text-[11px] text-[var(--muted)] mt-1.5">{dx('dx.bm.insufficientHint')}</p>
                    <p className="text-[11px] text-[var(--muted)] mt-1">
                      {dx('dx.bm.incomparable', { reason: dx(`dx.bm.reason.${reasonFor(current)}`) })}
                    </p>
                  </>
                ) : (
                  <ul className="space-y-1 text-[11.5px]">
                    <Row label={dx('dx.bm.colPeers')} value={fmt.num(current.peerCount)} />
                    <Row
                      label={dx('dx.bm.colMargin')}
                      value={`${fmt.pct(current.margin)} · ${dx('dx.bm.colPeerMargin')} ${fmt.pct(current.peerMedians.margin)}`}
                    />
                    <Row
                      label={dx('dx.bm.colCostPerClient')}
                      value={`${fmt.moneyNumber(current.costPerClient)} · ${fmt.moneyNumber(current.peerMedians.costPerClient)}`}
                    />
                    <Row
                      label={dx('dx.bm.colProfitPerClient')}
                      value={`${fmt.moneyNumber(current.profitPerClient)} · ${fmt.moneyNumber(current.peerMedians.profitPerClient)}`}
                    />
                    <Row
                      label={dx('dx.bm.colPar')}
                      value={`${fmt.pct(current.par30)} · ${fmt.pct(current.peerMedians.par30)}`}
                    />
                  </ul>
                )}
                <div className="mt-2 pt-2 border-t border-[var(--line)] text-[10.5px] text-[var(--muted)]">
                  {dx('dx.bm.contextLine', {
                    staff: fmt.num(current.staff),
                    portfolio: fmt.moneyCompact(current.portfolio),
                    since: current.since || '—',
                  })}
                </div>
              </>
            ) : (
              <Empty title={dx('dx.noData')} />
            )}
          </Panel>

          <Panel
            title={dx('dx.peer.title')}
            hint={dx('dx.peer.sub', { n: peers.length })}
            action={<Scale size={14} className="text-[var(--teal)]" />}
          >
            {!peer ? (
              <Empty title={dx('dx.peer.none')} />
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <select
                    className="input !h-8 !text-[11.5px] !w-auto"
                    value={peer.metric.id}
                    onChange={(e) => setPeerMetric(e.target.value)}
                    aria-label={dx('dx.peer.pick')}
                  >
                    {peers.map((p) => (
                      <option key={p.metric.id} value={p.metric.id}>
                        {lang === 'ar' ? p.metric.nameAr || p.metric.nameEn : p.metric.nameEn}
                      </option>
                    ))}
                  </select>
                  <span className="text-[10.5px] text-[var(--muted)]">{dx('dx.peer.reported', { n: fmt.num(peer.n) })}</span>
                </div>
                {peer.onlyOne ? (
                  <p className="text-[11.5px] text-[var(--warn)] mb-2">{dx('dx.peer.onlyOne')}</p>
                ) : null}
                <div className="overflow-auto">
                  <table className="w-full text-[12px]">
                    <thead>
                      <tr className="text-[var(--muted)] text-[11px] uppercase tracking-wide">
                        <th className="text-start py-2">{dx('dx.peer.colBranch')}</th>
                        <th className="text-end py-2">{dx('dx.peer.colValue')}</th>
                        <th className="text-end py-2">{dx('dx.peer.colPercentile')}</th>
                        <th className="text-end py-2">{dx('dx.peer.colGap')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {peer.rows.map((r) => (
                        <tr key={r.branchId} className="border-t border-[var(--line)]">
                          <td className="py-2">{pick(r.branch, 'name') || r.branchId}</td>
                          <td className="py-2 text-end tabular-nums">{fmtMetric(r.value)}</td>
                          <td className="py-2 text-end tabular-nums">
                            {r.percentile == null ? '—' : `${fmt.num(r.percentile)}%`}
                          </td>
                          <td className="py-2 text-end tabular-nums">
                            {r.gap == null ? (
                              <span className="text-[10.5px] text-[var(--muted)]">{dx('dx.peer.noTarget')}</span>
                            ) : (
                              <span className={r.ahead ? 'text-[#0a7a54]' : 'text-[var(--warn)]'}>
                                {r.ahead ? '+' : '−'}
                                {fmtMetric(Math.abs(r.gap))}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-2 text-[10.5px] text-[var(--muted)] leading-relaxed">
                  {peer.target == null ? dx('dx.peer.targetMissing') : dx('dx.peer.target', { v: fmtMetric(peer.target) })}
                </p>
              </>
            )}
          </Panel>

          <Panel
            title={dx('dx.bm.bestPractice')}
            hint={dx('dx.bm.bestPracticeHint')}
            action={<Award size={14} className="text-[var(--teal)]" />}
          >
            {candidates.length === 0 ? (
              <p className="text-[11.5px] text-[var(--muted)]">{dx('dx.bm.none')}</p>
            ) : (
              <ul className="space-y-2">
                {candidates.map((c) => (
                  <li key={c.id} className="border border-[var(--line)] rounded-lg px-2.5 py-2">
                    <div className="text-[12px] font-medium text-[var(--navy)]">{pick(c, 'name')}</div>
                    <div className="text-[10.5px] text-[var(--muted)] mt-0.5">
                      {dx('dx.bm.contextLine', {
                        staff: fmt.num(c.staff),
                        portfolio: fmt.moneyCompact(c.portfolio),
                        since: c.since || '—',
                      })}
                    </div>
                    <div className="text-[11px] mt-1 num">
                      {dx('dx.bm.colMargin')}: <span className="font-medium">{fmt.pct(c.margin)}</span> ·{' '}
                      {dx('dx.bm.colPeerMargin')}: {fmt.pct(c.peerMedians.margin)}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-3 pt-2 border-t border-[var(--line)]">
              <div className="kicker mb-1 flex items-center gap-1">
                <Scale size={11} /> {dx('dx.bm.limitations')}
              </div>
              <ul className="space-y-1">
                {['limitation1', 'limitation2', 'limitation3'].map((k) => (
                  <li key={k} className="flex gap-1.5 text-[10.5px] text-[var(--muted)] leading-snug">
                    <span className="mt-[5px] w-1 h-1 rounded-full bg-current shrink-0" />
                    {dx(`dx.bm.${k}`)}
                  </li>
                ))}
              </ul>
              <p className="text-[10.5px] text-[var(--muted)] mt-2">{dx('dx.bm.tenantNote')}</p>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  )
}

function Row({ label, value }) {
  return (
    <li className="flex items-center justify-between gap-2">
      <span className="text-[var(--muted)]">{label}</span>
      <span className="num font-medium text-[var(--ink)] text-end">{value}</span>
    </li>
  )
}

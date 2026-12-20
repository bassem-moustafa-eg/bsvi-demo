import React, { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge, Empty, PageIntro, Panel, Segmented } from '../components/Ui'
import { useLocale } from '../i18n/LocaleProvider'
import { intelCopy } from '../i18n/intelCopy'
import { useIntel } from '../data/IntelProvider'
import { useData } from '../data/DataProvider'
import { useMonthSource } from '../data/monthSource'
import { DECISION_STATUSES, decisionOutcome } from '../data/decision'

const makeT = (lang) => (key, vars) => {
  const raw = intelCopy[lang]?.[key] ?? intelCopy.en[key] ?? key
  if (!vars) return raw
  return String(raw).replace(/\{(\w+)\}/g, (_, k) => (vars[k] != null ? vars[k] : `{${k}}`))
}

const statusTone = (id) => {
  const meta = DECISION_STATUSES.find((s) => s.id === id)
  return (meta && meta.tone) || 'neutral'
}

const DECIDED = ['approved', 'implementing', 'measured', 'closed']
const monthOf = (iso) => (iso ? String(iso).slice(0, 7) : '')

/**
 * Every decision the company has taken, one row each: when it was decided, who
 * owns it, what it promised, whether the promise held, and what moved in the
 * months after it. The figure after a decision is the branch's own reported
 * profit — a fact from the stored months, not a claim that the decision caused
 * the move. That distinction is why the column says what changed, not why.
 */
export default function DecisionHistory() {
  const { t, lang, fmt, pick } = useLocale()
  const dx = makeT(lang)
  const { decisions, loading } = useIntel()
  const { months } = useData()
  const src = useMonthSource()
  const [filter, setFilter] = useState('all')

  const latest = months && months.length ? months[months.length - 1] : null

  const rows = useMemo(() => {
    const list = (decisions || []).map((d) => {
      const approvedEntry = (d.history || []).find((h) => /approve/i.test(String(h.action || '')))
      const decidedAt = d.approvedAt || approvedEntry?.at || d.createdAt || ''
      const atMonth = monthOf(decidedAt)
      const profitAt = (month) => {
        if (!month || !months || !months.includes(month)) return null
        const monthRows = src.rowsFor(month) || []
        const scoped = d.branchId ? monthRows.filter((r) => String(r.id) === String(d.branchId)) : monthRows
        if (!scoped.length) return null
        return scoped.reduce((a, r) => a + (Number(r.profit) || 0), 0)
      }
      const before = profitAt(atMonth)
      const after = profitAt(latest)
      const comparable = before != null && after != null && atMonth !== latest
      return {
        d,
        decidedAt,
        atMonth,
        before,
        after,
        comparable,
        delta: comparable ? after - before : null,
        outcome: decisionOutcome(d),
        owner: d.ownerName ? (lang === 'ar' ? d.ownerName.ar || d.ownerName.en : d.ownerName.en || d.ownerName.ar) : '',
      }
    })
    const filtered =
      filter === 'decided'
        ? list.filter((r) => DECIDED.includes(String(r.d.status || '').toLowerCase()))
        : filter === 'measured'
          ? list.filter((r) => r.outcome)
          : list
    return filtered.sort((a, b) => String(b.decidedAt || '').localeCompare(String(a.decidedAt || '')))
  }, [decisions, filter, latest, lang, months, src])

  if (loading && !(decisions || []).length) return <Empty title={t('common.loading')} />

  return (
    <div className="rise">
      <PageIntro title={dx('dxh.title')} subtitle={dx('dxh.sub')}>
        <Link to="/decision-intelligence" className="btn btn-secondary text-[12px]">
          {dx('dxh.backToRegister')}
        </Link>
      </PageIntro>

      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[13px] font-semibold text-[var(--navy)]">
          {t('common.showing')} <span className="num">{fmt.num(rows.length)}</span>
        </h2>
        <Segmented
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: dx('dxh.filterAll'), count: (decisions || []).length },
            { value: 'decided', label: dx('dxh.filterDecided') },
            { value: 'measured', label: dx('dxh.filterMeasured') },
          ]}
        />
      </div>

      <Panel bodyClass="!p-0">
        {rows.length === 0 ? (
          <Empty title={dx('dxh.empty')} />
        ) : (
          <div className="divide-y divide-[var(--line)]">
            {rows.map((r) => (
              <div key={r.d.id} className="p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-[12.5px] font-medium">{pick(r.d, 'title')}</div>
                    <div className="mt-0.5 text-[10.5px] text-[var(--muted)] num">
                      {r.d.code} · {r.owner || '—'} · {r.decidedAt ? fmt.dateLabel(r.decidedAt) : '—'}
                    </div>
                  </div>
                  <Badge tone={statusTone(String(r.d.status || '').toLowerCase())}>
                    {dx(`dx.dstatus.${String(r.d.status || '').toLowerCase()}`)}
                  </Badge>
                </div>
                <dl className="mt-2 grid grid-cols-1 gap-1 text-[11.5px] sm:grid-cols-2">
                  <div className="flex gap-1.5">
                    <dt className="text-[var(--muted)]">{dx('dxh.colOutcome')}:</dt>
                    <dd>
                      {r.outcome ? (
                        <span className={r.outcome.met ? 'text-[#0a7a54]' : 'text-[#b91c1c]'}>
                          {dx(r.outcome.met ? 'dx.dec.met' : 'dx.dec.missed')} · {fmt.num1(r.outcome.abs)}
                        </span>
                      ) : (
                        <span className="text-[var(--muted)]">{dx('dx.hist.noTarget')}</span>
                      )}
                    </dd>
                  </div>
                  <div className="flex gap-1.5">
                    <dt className="text-[var(--muted)]">{dx('dxh.colChanged')}:</dt>
                    <dd className="num">
                      {r.comparable ? (
                        dx('dxh.changeLine', {
                          was: fmt.moneyCompact(r.before),
                          now: fmt.moneyCompact(r.after),
                          pct: r.before ? fmt.pct(((r.after - r.before) / Math.abs(r.before)) * 100, 1) : '—',
                        })
                      ) : (
                        <span className="text-[var(--muted)]">{dx('dxh.noComparison')}</span>
                      )}
                    </dd>
                  </div>
                </dl>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <Panel className="mt-4" title={dx('dxh.noteTitle')}>
        <p className="text-[12px] leading-relaxed text-[var(--muted)]">{dx('dxh.note')}</p>
      </Panel>
    </div>
  )
}

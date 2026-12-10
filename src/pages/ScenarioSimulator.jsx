import React, { useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, RotateCcw, Save, Trash2 } from 'lucide-react'
import Chart from '../components/Chart'
import { Badge, Empty, Grid, Kpi, PageIntro, Panel } from '../components/Ui'
import { Field, NoAccess, Notice, Select, TextInput } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { intelCopy } from '../i18n/intelCopy'
import { useGovernance } from '../data/GovernanceProvider'
import { useIntel } from '../data/IntelProvider'
import { useData } from '../data/DataProvider'
import { branchRollup, summarise } from '../data/analytics'
import { SCENARIO_ASSUMPTIONS, normaliseInputs, projectScenario, scenarioSensitivity } from '../data/decision'

const makeT = (lang) => (key, vars) => {
  const raw = intelCopy[lang]?.[key] ?? intelCopy.en[key] ?? key
  if (!vars) return raw
  return String(raw).replace(/\{(\w+)\}/g, (_, k) => (vars[k] != null ? vars[k] : `{${k}}`))
}

const EMPTY_INPUTS = { revenuePct: 0, costPct: 0, volumePct: 0, staffPct: 0 }

export default function ScenarioSimulator() {
  const { lang, fmt, pick } = useLocale()
  const dx = makeT(lang)
  const intel = useIntel()
  const { visibleBranchIds } = useGovernance()
  const { branches, metrics, months, month, setMonth, loading } = useData()

  const [scopeId, setScopeId] = useState('')
  const [inputs, setInputs] = useState(EMPTY_INPUTS)
  const [name, setName] = useState('')
  const [flash, setFlash] = useState('')
  const [error, setError] = useState('')

  const model = useMemo(() => {
    if (!month) return null
    const reach = new Set(visibleBranchIds || [])
    const scoped = (branches || []).filter((b) => reach.has(b.id))
    const rows = branchRollup(scoped, metrics, month)
    return { rows, group: summarise(rows) }
  }, [branches, metrics, month, visibleBranchIds])

  if (!intel.canSimulate) {
    return (
      <div className="rise">
        <PageIntro title={dx('dx.scn.title')} subtitle={dx('dx.scn.sub')} />
        <NoAccess title={dx('dx.noAccess')} hint={dx('dx.noAccessHint')} />
      </div>
    )
  }
  if (loading || !model) return <Empty title={dx('dx.noData')} />

  const branch = scopeId ? model.rows.find((r) => r.id === scopeId) : null
  const baseline = branch || (model.rows.length ? model.group : null)
  if (!baseline || (!branch && !model.rows.length)) {
    return (
      <div className="rise">
        <PageIntro title={dx('dx.scn.title')} subtitle={dx('dx.scn.sub')} />
        <Panel title={dx('dx.scn.title')}>
          <Empty title={dx('dx.scn.noBaseline')} />
        </Panel>
      </div>
    )
  }

  const projection = projectScenario(baseline, inputs)
  const sensitivity = scenarioSensitivity(baseline, inputs)
  const scopeLabel = branch ? pick(branch, 'name') : dx('dx.tenantWide')

  const saved = (intel.scenarios || [])
    .filter((s) => s.status !== 'archived')
    .filter((s) => (s.scopeId || '') === (scopeId || '') && (s.month || '') === month)

  const setField = (key, value) => setInputs((prev) => ({ ...prev, [key]: value === '' ? 0 : Number(value) }))

  const save = async () => {
    setError('')
    if (!String(name).trim()) {
      setError(dx('dx.dec.needTitle'))
      return
    }
    const res = await intel.saveScenario({
      nameEn: name,
      nameAr: name,
      scopeId: scopeId || '',
      scopeLabel,
      month,
      inputs: normaliseInputs(inputs),
      method: 'scenario-v1',
      baseline: {
        revenue: baseline.revenue,
        directCost: baseline.directCost,
        opex: baseline.opex,
        profit: baseline.profit,
        margin: baseline.margin,
      },
      result: {
        revenue: projection.revenue,
        cost: projection.cost,
        profit: projection.profit,
        margin: projection.margin,
        breakEvenRevenue: projection.breakEvenRevenue,
      },
    })
    if (res.ok) {
      setName('')
      setFlash(dx('dx.scn.saved'))
      setTimeout(() => setFlash(''), 4000)
    } else {
      setError(res.error?.code === 'perm' ? dx('dx.error.perm', { perm: 'decisions.create' }) : dx('dx.error.write'))
    }
  }

  return (
    <div className="rise">
      <PageIntro title={dx('dx.scn.title')} subtitle={dx('dx.scn.sub')}>
        <select className="input" value={month} onChange={(e) => setMonth(e.target.value)} aria-label={dx('dx.period')}>
          {months.map((m) => (
            <option key={m} value={m}>
              {fmt.monthLabel(m)}
            </option>
          ))}
        </select>
      </PageIntro>

      <Notice tone="info" className="mb-3">
        {dx('dx.scn.notice')}
      </Notice>

      {flash ? (
        <div className="mb-3 rounded-lg border border-[var(--pos)] bg-[var(--pos-soft)] px-3 py-2 text-[11.5px] text-[#0a7a54] flex items-center gap-1.5">
          <CheckCircle2 size={13} /> {flash}
        </div>
      ) : null}

      <Grid cols={4}>
        <Kpi label={`${dx('dx.scn.profit')} · ${dx('dx.scn.scenario')}`} value={fmt.moneyCompact(projection.profit)} tone={projection.profit >= 0 ? 'pos' : 'neg'} hint={`${dx('dx.scn.baseline')}: ${fmt.moneyCompact(baseline.profit)}`} />
        <Kpi label={`${dx('dx.scn.margin')} · ${dx('dx.scn.scenario')}`} value={fmt.pct(projection.margin)} tone={projection.margin >= 12 ? 'pos' : 'warn'} hint={`${dx('dx.scn.baseline')}: ${fmt.pct(baseline.margin)}`} />
        <Kpi
          label={dx('dx.scn.delta')}
          value={fmt.moneyCompact(projection.deltaProfit)}
          tone={projection.deltaProfit >= 0 ? 'pos' : 'neg'}
          hint={dx('dx.scn.sensitivity')}
        />
        <Kpi
          label={dx('dx.scn.breakeven')}
          value={projection.breakEvenRevenue == null ? '—' : fmt.moneyCompact(projection.breakEvenRevenue)}
          tone="teal"
          hint={projection.breakEvenRevenue == null ? dx('dx.scn.breakevenNa') : `${dx('dx.scn.revenue')}: ${fmt.moneyCompact(projection.revenue)}`}
        />
      </Grid>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 mt-3">
        <Panel
          title={dx('dx.scn.inputs')}
          hint={`${dx('dx.scn.scope')}: ${scopeLabel}`}
          action={
            <button type="button" className="btn h-8 px-2.5 text-[11px]" onClick={() => setInputs(EMPTY_INPUTS)}>
              <RotateCcw size={12} /> {dx('dx.scn.reset')}
            </button>
          }
        >
          <Field label={dx('dx.scn.scope')} className="mb-2">
            <Select
              options={[{ value: '', label: dx('dx.tenantWide') }, ...model.rows.map((r) => ({ value: r.id, label: pick(r, 'name') }))]}
              value={scopeId}
              onChange={(e) => setScopeId(e.target.value)}
            />
          </Field>
          <div className="space-y-2">
            {['revenuePct', 'costPct', 'volumePct', 'staffPct'].map((key) => (
              <Field key={key} label={`${dx(`dx.scn.${key}`)} (%)`}>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min="-40"
                    max="40"
                    step="1"
                    value={inputs[key]}
                    onChange={(e) => setField(key, e.target.value)}
                    className="flex-1"
                    aria-label={dx(`dx.scn.${key}`)}
                  />
                  <input
                    type="number"
                    className="input w-[74px] num"
                    value={inputs[key]}
                    onChange={(e) => setField(key, e.target.value)}
                  />
                </div>
              </Field>
            ))}
          </div>
        </Panel>

        <Panel className="lg:col-span-2" title={dx('dx.scn.chart')} hint={dx('dx.scn.methodNote')}>
          <Chart
            spec={{
              kind: 'bar',
              labels: [dx('dx.scn.revenue'), dx('dx.scn.cost')],
              series: [
                { name: dx('dx.scn.baseline'), data: [Math.round(baseline.revenue), Math.round(baseline.cost)] },
                { name: dx('dx.scn.scenario'), data: [Math.round(projection.revenue), Math.round(projection.cost)] },
              ],
            }}
          />
          <table className="tbl mt-3">
            <thead>
              <tr>
                <th />
                <th className="text-end">{dx('dx.scn.baseline')}</th>
                <th className="text-end">{dx('dx.scn.scenario')}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>{dx('dx.scn.revenue')}</td>
                <td className="text-end num">{fmt.moneyNumber(baseline.revenue)}</td>
                <td className="text-end num">{fmt.moneyNumber(projection.revenue)}</td>
              </tr>
              <tr>
                <td>{dx('dx.scn.cost')}</td>
                <td className="text-end num">{fmt.moneyNumber(baseline.cost)}</td>
                <td className="text-end num">{fmt.moneyNumber(projection.cost)}</td>
              </tr>
              <tr>
                <td className="font-medium">{dx('dx.scn.profit')}</td>
                <td className={`text-end num ${baseline.profit < 0 ? 'text-[#b91c1c]' : ''}`}>{fmt.moneyNumber(baseline.profit)}</td>
                <td className={`text-end num font-medium ${projection.profit < 0 ? 'text-[#b91c1c]' : 'text-[#0a7a54]'}`}>
                  {fmt.moneyNumber(projection.profit)}
                </td>
              </tr>
              <tr>
                <td>{dx('dx.scn.margin')}</td>
                <td className="text-end num">{fmt.pct(baseline.margin)}</td>
                <td className="text-end num">{fmt.pct(projection.margin)}</td>
              </tr>
            </tbody>
          </table>

          <div className="mt-3 pt-3 border-t border-[var(--line)]">
            <div className="kicker mb-1.5">{dx('dx.scn.sensitivity')}</div>
            <div className="tbl-scroll">
              <table className="tbl">
                <thead>
                  <tr>
                    {sensitivity.map((s) => (
                      <th key={s.step} className="text-end num">
                        {s.revenuePct > 0 ? '+' : ''}
                        {s.revenuePct}%
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    {sensitivity.map((s) => (
                      <td key={s.step} className={`text-end num ${s.profit < 0 ? 'text-[#b91c1c]' : ''}`}>
                        {fmt.moneyCompact(s.profit)}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="text-[10.5px] text-[var(--muted)] mt-1">{dx('dx.scn.sensitivityHint')}</p>
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mt-3">
        <Panel title={dx('dx.scn.assumptions')} hint={dx('dx.scn.methodNote')}>
          <ul className="space-y-1.5">
            {SCENARIO_ASSUMPTIONS.map((a) => (
              <li key={a} className="flex gap-1.5 text-[11.5px] text-[var(--ink-soft)] leading-snug">
                <span className="mt-[5px] w-1 h-1 rounded-full bg-[var(--teal)] shrink-0" />
                {dx(`dx.scn.assumption.${a}`)}
              </li>
            ))}
          </ul>
          <div className="mt-3 pt-2 border-t border-[var(--line)] flex flex-wrap items-center gap-1.5">
            <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder={dx('dx.scn.name')} className="flex-1 min-w-[150px]" />
            <button type="button" className="btn btn-primary h-9 px-3 text-[11.5px]" onClick={save} disabled={intel.busy}>
              <Save size={12} /> {dx('dx.scn.save')}
            </button>
          </div>
          {error ? (
            <div className="mt-1.5 text-[11px] text-[#b91c1c] flex items-center gap-1">
              <AlertTriangle size={11} /> {error}
            </div>
          ) : null}
        </Panel>

        <Panel title={dx('dx.scn.savedTitle')} hint={`${scopeLabel} · ${fmt.monthLabel(month)}`} bodyClass="!p-0">
          {saved.length === 0 ? (
            <Empty title={dx('dx.scn.savedEmpty')} />
          ) : (
            <div className="tbl-scroll">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>{dx('dx.scn.name')}</th>
                    <th>{dx('dx.scn.inputs')}</th>
                    <th className="text-end">{dx('dx.scn.profit')}</th>
                    <th className="text-end">{dx('dx.scn.margin')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {saved.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <div className="font-medium text-[var(--ink)] max-w-[140px] truncate">{pick(s, 'name')}</div>
                        <div className="text-[10px] text-[var(--muted)]">
                          {dx('dx.scn.by')}: {s.createdByNameEn || '—'}
                        </div>
                      </td>
                      <td className="text-[10.5px] text-[var(--muted)] num">
                        {dx('dx.scn.inputsLine', {
                          revenue: `${s.inputs?.revenuePct ?? 0}%`,
                          cost: `${s.inputs?.costPct ?? 0}%`,
                          volume: `${s.inputs?.volumePct ?? 0}%`,
                          staff: `${s.inputs?.staffPct ?? 0}%`,
                        })}
                      </td>
                      <td className={`text-end num ${(s.result?.profit ?? 0) < 0 ? 'text-[#b91c1c]' : ''}`}>
                        {fmt.moneyCompact(s.result?.profit ?? 0)}
                      </td>
                      <td className="text-end num">{fmt.pct(s.result?.margin ?? 0)}</td>
                      <td className="text-end">
                        <button
                          type="button"
                          className="btn h-8 px-2.5 text-[11px]"
                          onClick={() => intel.archiveScenario(s)}
                          aria-label={dx('dx.scn.archive')}
                        >
                          <Trash2 size={12} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="px-4 py-2 border-t border-[var(--line)] flex items-center gap-2">
            <Badge tone="neutral">{dx('dx.scn.method')}: {dx('dx.scn.methodNote')}</Badge>
          </div>
        </Panel>
      </div>
    </div>
  )
}

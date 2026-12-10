import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle } from 'lucide-react'
import { Badge, Empty, Grid, Kpi, PageIntro, Panel, Segmented } from '../components/Ui'
import { NoAccess } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { useFinance } from '../data/FinanceProvider'
import { qualityIssues, qualityScore } from '../data/finance'

export default function FinanceQuality() {
  const { t, fmt, pick } = useLocale()
  const navigate = useNavigate()
  const { can, visibleEntries, validationContext } = useFinance()
  const [severity, setSeverity] = useState('all')

  const issues = useMemo(() => qualityIssues(visibleEntries, validationContext), [visibleEntries, validationContext])
  const score = useMemo(() => qualityScore(visibleEntries, validationContext), [visibleEntries, validationContext])

  const filtered = issues.filter((i) => (severity === 'all' ? true : i.severity === severity))
  const counts = {
    high: issues.filter((i) => i.severity === 'high').length,
    medium: issues.filter((i) => i.severity === 'medium').length,
    low: issues.filter((i) => i.severity === 'low').length,
  }

  if (!can('financial.view')) return <NoAccess title={t('fc.noPermTitle')} hint={t('fc.noPermHint')} />

  return (
    <div className="rise">
      <PageIntro title={t('fc.dqTitle')} subtitle={t('fc.dqSub')} />

      <Grid cols={4}>
        <Kpi
          label={t('fc.dqOpen')}
          value={fmt.num(issues.length)}
          tone={counts.high ? 'neg' : counts.medium ? 'warn' : 'pos'}
        />
        <Kpi label={t('fc.sev.high')} value={fmt.num(counts.high)} tone={counts.high ? 'neg' : 'neutral'} />
        <Kpi label={t('fc.sev.medium')} value={fmt.num(counts.medium)} tone={counts.medium ? 'warn' : 'neutral'} />
        <Kpi
          label={t('fc.dqScore', { n: score.clean, m: score.total })}
          value={score.pct == null ? '—' : fmt.pct(score.pct, 0)}
          tone="teal"
        />
      </Grid>
      <p className="text-[10.5px] text-[var(--muted)] mt-2">
        {t('fc.dqFormula', { pct: score.pct == null ? '—' : fmt.pct(score.pct, 1) })}
      </p>

      <Panel
        className="mt-3"
        bodyClass="!p-0"
        title={t('fc.dqOpen')}
        hint={t('fc.count', { n: filtered.length })}
        action={
          <Segmented
            value={severity}
            onChange={setSeverity}
            options={[
              { value: 'all', label: t('fc.sev.all'), count: issues.length },
              { value: 'high', label: t('fc.sev.high'), count: counts.high },
              { value: 'medium', label: t('fc.sev.medium'), count: counts.medium },
              { value: 'low', label: t('fc.sev.low'), count: counts.low },
            ]}
          />
        }
      >
        {filtered.length === 0 ? (
          <Empty title={t('fc.dqEmpty')} hint={t('fc.dqSub')} />
        ) : (
          <div className="tbl-scroll">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{t('fc.dqSeverity')}</th>
                  <th>{t('fc.dqIssue')}</th>
                  <th>{t('fc.dqRecord')}</th>
                  <th>{t('fc.colBranch')}</th>
                  <th>{t('fc.dqOwner')}</th>
                  <th>{t('fc.colStatus')}</th>
                  <th>{t('fc.dqDetected')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filtered.map((issue) => (
                  <tr key={issue.id}>
                    <td>
                      <Badge tone={issue.severity === 'high' ? 'neg' : issue.severity === 'medium' ? 'warn' : 'neutral'}>
                        {t(`fc.sev.${issue.severity}`)}
                      </Badge>
                    </td>
                    <td className="max-w-[240px]">
                      <span className="flex items-start gap-1.5">
                        <AlertTriangle size={11} className="text-[var(--warn)] mt-0.5 shrink-0" />
                        <span className="text-[11.5px] text-[var(--ink)]">{t(`fc.issue.${issue.issue}`)}</span>
                      </span>
                      {issue.vars ? (
                        <span className="block text-[10.5px] text-[var(--muted)] mt-0.5">
                          {Object.entries(issue.vars).map(([k, v]) => `${k}: ${v}`).join(' · ')}
                        </span>
                      ) : null}
                    </td>
                    <td className="num text-[11.5px] text-[var(--navy)]">{issue.ref}</td>
                    <td className="text-[11px] text-[var(--muted)]">
                      {(validationContext.branches || []).find((b) => b.id === issue.branchId)
                        ? pick((validationContext.branches || []).find((b) => b.id === issue.branchId), 'name')
                        : issue.branchId}
                    </td>
                    <td className="text-[11px] text-[var(--muted)]">{pick(issue, 'ownerName') || issue.ownerId}</td>
                    <td className="text-[11px] text-[var(--muted)]">{t(`fc.status.${issue.status}`)}</td>
                    <td className="text-[10.5px] text-[var(--muted)] whitespace-nowrap">{fmt.dateLabel(issue.detectedAt)}</td>
                    <td className="text-end">
                      <button
                        type="button"
                        className="btn !h-7 !text-[10.5px]"
                        onClick={() => navigate('/finance/records')}
                      >
                        {t('fc.openRecord')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <p className="text-[10.5px] text-[var(--muted)] mt-2">{t('fc.dqSub')}</p>
    </div>
  )
}

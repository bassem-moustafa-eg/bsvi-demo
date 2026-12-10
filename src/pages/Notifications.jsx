import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle, Bell, BellRing, CheckCheck, Info } from 'lucide-react'
import { Badge, Empty, Grid, Kpi, PageIntro, Panel, Segmented } from '../components/Ui'
import { Notice } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { workCopy } from '../i18n/workCopy'
import { useWork } from '../data/WorkProvider'

const makeT = (lang) => (key, vars) => {
  const raw = workCopy[lang]?.[key] ?? workCopy.en[key] ?? key
  if (!vars) return raw
  return String(raw).replace(/\{(\w+)\}/g, (_, k) => (vars[k] != null ? vars[k] : `{${k}}`))
}

const sevTone = { critical: 'neg', warn: 'warn', info: 'info' }
const kindIcon = {
  taskAssigned: BellRing,
  taskReturned: AlertTriangle,
  taskOverdue: AlertTriangle,
  taskReview: Bell,
  finApprove: BellRing,
  finReview: Bell,
  finReturned: AlertTriangle,
  invApproval: Bell,
  invExpiring: AlertTriangle,
}

export default function Notifications() {
  const { lang, fmt } = useLocale()
  const w = makeT(lang)
  const navigate = useNavigate()
  const work = useWork()
  const [filter, setFilter] = useState('all')

  const items = work.notifications

  const filtered = useMemo(() => {
    if (filter === 'all') return items
    if (filter === 'unread') return items.filter((n) => !work.unread.includes(n))
    return items.filter((n) => n.severity === filter)
  }, [items, filter, work.unread])

  const counts = useMemo(
    () => ({
      critical: items.filter((n) => n.severity === 'critical').length,
      warn: items.filter((n) => n.severity === 'warn').length,
      info: items.filter((n) => n.severity === 'info').length,
    }),
    [items],
  )

  const whyFor = (item) => {
    if (item.kind.startsWith('task')) return w('wk.notif.why.task')
    if (item.kind === 'finReturned') return w('wk.notif.why.returned')
    if (item.kind.startsWith('fin')) return w('wk.notif.why.fin')
    return w('wk.notif.why.inv')
  }

  return (
    <div className="rise">
      <PageIntro title={w('wk.notif.title')} subtitle={w('wk.notif.sub')}>
        <button
          type="button"
          className="btn !h-8 !text-[11.5px]"
          onClick={work.markAllRead}
          disabled={work.unread.length === 0}
        >
          <CheckCheck size={13} /> {w('wk.notif.markAll')}
        </button>
      </PageIntro>

      <Notice>{w('wk.notif.notice')}</Notice>

      <Grid cols={4} className="mt-4">
        <Kpi label={w('wk.notif.unread', { n: work.unread.length })} value={fmt.num(work.unread.length)} tone={work.unread.length ? 'warn' : 'pos'} icon={Bell} />
        <Kpi label={w('wk.notif.sev.critical')} value={fmt.num(counts.critical)} tone={counts.critical ? 'neg' : 'neutral'} icon={AlertTriangle} />
        <Kpi label={w('wk.notif.sev.warn')} value={fmt.num(counts.warn)} tone={counts.warn ? 'warn' : 'neutral'} icon={BellRing} />
        <Kpi label={w('wk.notif.sev.info')} value={fmt.num(counts.info)} tone="info" icon={Info} />
      </Grid>

      <div className="mt-4">
        <Segmented
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: w('wk.notif.all'), count: items.length },
            { value: 'unread', label: w('wk.notif.unread', { n: work.unread.length }), count: work.unread.length },
            { value: 'critical', label: w('wk.notif.sev.critical'), count: counts.critical },
            { value: 'warn', label: w('wk.notif.sev.warn'), count: counts.warn },
            { value: 'info', label: w('wk.notif.sev.info'), count: counts.info },
          ]}
        />
      </div>

      <div className="mt-3">
        {filtered.length === 0 ? (
          <Panel title={w('wk.notif.title')}>
            <Empty title={w('wk.notif.empty')} hint={w('wk.notif.emptyHint')} />
          </Panel>
        ) : (
          <div className="card divide-y divide-[var(--line)] overflow-hidden">
            {filtered.map((item) => {
              const isUnread = work.unread.some((n) => n.id === item.id)
              const Icon = kindIcon[item.kind] || Bell
              return (
                <div key={item.id} className={`px-3.5 py-3 flex items-start gap-2.5 ${isUnread ? 'bg-[var(--surface-2)]' : ''}`}>
                  <Icon
                    size={15}
                    className={`shrink-0 mt-0.5 ${
                      item.severity === 'critical'
                        ? 'text-[var(--neg)]'
                        : item.severity === 'warn'
                          ? 'text-[var(--warn)]'
                          : 'text-[var(--info)]'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[12px] font-medium text-[var(--ink)] leading-snug">
                        {w(`wk.notif.${item.kind}`, item.vars)}
                      </p>
                      <Badge tone={sevTone[item.severity] || 'neutral'}>{w(`wk.notif.sev.${item.severity}`)}</Badge>
                    </div>
                    <p className="text-[10.5px] text-[var(--muted)] mt-1 leading-snug">
                      {whyFor(item)}
                      {item.at ? ` · ${fmt.dateLabel(item.at)}` : ''}
                      {item.ref ? ` · ${item.ref}` : ''}
                    </p>
                    <div className="flex items-center gap-2 mt-1.5">
                      <button
                        type="button"
                        className="btn !h-7 !text-[11px]"
                        onClick={() => {
                          work.markRead(item.id)
                          navigate(item.to)
                        }}
                      >
                        {w('wk.notif.open')}
                      </button>
                      {isUnread ? (
                        <button
                          type="button"
                          className="text-[10.5px] text-[var(--muted)] hover:text-[var(--navy)]"
                          onClick={() => work.markRead(item.id)}
                        >
                          {w('wk.notif.markRead')}
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

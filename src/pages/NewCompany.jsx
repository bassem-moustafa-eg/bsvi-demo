import React, { useEffect, useMemo, useState } from 'react'
import { Building2, Check, Plus, Trash2 } from 'lucide-react'
import { Badge, Card, Empty, Grid, Kpi, PageIntro, Panel } from '../components/Ui'
import { NoAccess, Notice } from '../components/GovUi'
import { useLocale } from '../i18n/LocaleProvider'
import { useGovernance } from '../data/GovernanceProvider'
import { supabase, backendEnabled, backendUrl, backendAnon } from '../lib/backend'

const blankBranch = () => ({ nameEn: '', nameAr: '', govEn: '', govAr: '', code: '' })

const password = () => {
  const words = ['Amber', 'Cedar', 'Falcon', 'Harbor', 'Lantern', 'Marble', 'Nile', 'Orchid', 'Quartz', 'River', 'Saffron', 'Tiger']
  const pick = () => words[Math.floor(Math.random() * words.length)]
  const n = String(Math.floor(1000 + Math.random() * 8999))
  return `${pick()}-${pick()}-${n}`
}

/**
 * Creates a company from a sector template. One call to the provision function
 * builds the tenant, its admin login, its branches, its metric registry and a
 * starter set of figures. No code and no deploy per company.
 */
export default function NewCompany() {
  const { t, pick } = useLocale()
  const { can, me } = useGovernance()
  const canEdit = can('configuration.edit') || can('organization.edit')
  const allowed = canEdit || can('configuration.view') || can('organization.view')
  const [sectors, setSectors] = useState([])
  const [name, setName] = useState('')
  const [nameAr, setNameAr] = useState('')
  const [currency, setCurrency] = useState('EGP')
  const [sectorId, setSectorId] = useState('')
  const [branches, setBranches] = useState([blankBranch()])
  const [adminName, setAdminName] = useState('')
  const [adminEmail, setAdminEmail] = useState('')
  const [adminPass, setAdminPass] = useState(password())
  const [seed, setSeed] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [result, setResult] = useState(null)

  useEffect(() => {
    if (!allowed || !backendEnabled) return
    supabase
      .from('sectors')
      .select('id,name_en,name_ar,metrics,terminology')
      .is('tenant_id', null)
      .order('name_en')
      .then(({ data, error: err }) => {
        if (err) setError(err.message)
        setSectors(data || [])
        if (data?.[0]) setSectorId(data[0].id)
      })
  }, [allowed])

  const sector = useMemo(() => sectors.find((s) => s.id === sectorId), [sectors, sectorId])
  const term = sector?.terminology || {}

  const create = async () => {
    setBusy(true)
    setError(null)
    try {
      const { data: session } = await supabase.auth.getSession()
      const jwt = session?.session?.access_token
      if (!jwt) throw new Error(t('nc.sessionExpired'))
      const res = await fetch(`${backendUrl}/functions/v1/admin-provision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: backendAnon, Authorization: `Bearer ${jwt}` },
        body: JSON.stringify({
          company: { nameEn: name, nameAr, currency, sectorId },
          admin: { nameEn: adminName, nameAr: adminName, email: adminEmail, password: adminPass },
          branches: branches.filter((b) => b.nameEn.trim()),
          seed,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        const copy = {
          NOT_OWNER: t('nc.notOwner'),
          ADMIN_LOGIN_REQUIRED: t('nc.loginRequired'),
          BRANCH_REQUIRED: t('nc.branchRequired'),
          SECTOR_REQUIRED: t('nc.sectorRequired'),
          ADMIN_FAILED: t('nc.emailTaken'),
        }
        throw new Error(copy[data.error] || data.detail || data.error || t('nc.failed'))
      }
      setResult(data)
    } catch (err) {
      setError(err.message)
    }
    setBusy(false)
  }

  if (!allowed) {
    return (
      <div className="rise">
        <PageIntro title={t('nav.newCompany')} subtitle={t('nc.sub')} />
        <NoAccess title={t('gov.noAccessTitle')} hint={t('gov.noAccessBody', { role: me ? pick(me, 'name') : '—' })} />
      </div>
    )
  }

  if (result) {
    return (
      <div className="rise">
        <PageIntro title={t('nav.newCompany')} subtitle={t('nc.sub')} />
        <Panel title={t('nc.doneTitle')} hint={t('nc.doneHint')}>
          <div className="rounded-md border border-[var(--teal)] bg-[var(--teal-soft)] p-3">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--ink)]">
              <Check size={14} className="text-[var(--pos)]" />
              {result.company}
            </div>
            <dl className="mt-2 grid gap-1.5 text-[11.5px] sm:grid-cols-2">
              <div className="flex justify-between gap-2"><dt className="text-[var(--muted)]">{t('nc.tenantId')}</dt><dd className="font-mono text-[11px]">{result.tenant_id}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-[var(--muted)]">{t('nc.sector')}</dt><dd>{result.sector}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-[var(--muted)]">{t('nc.adminEmail')}</dt><dd className="font-mono text-[11px]" dir="ltr">{result.admin_email}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-[var(--muted)]">{t('nc.adminPassword')}</dt><dd className="font-mono text-[11px]" dir="ltr">{adminPass}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-[var(--muted)]">{t('nc.branchesMade')}</dt><dd>{result.branches}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-[var(--muted)]">{t('nc.metricsMade')}</dt><dd>{result.metrics}</dd></div>
            </dl>
            <p className="mt-2 text-[11px] leading-snug text-[var(--ink-soft)]">{t('nc.passwordNote')}</p>
          </div>
          <button type="button" className="btn mt-3 !h-8 !text-[11px]" onClick={() => setResult(null)}>
            <Plus size={12} />
            {t('nc.another')}
          </button>
        </Panel>
      </div>
    )
  }

  return (
    <div className="rise">
      <PageIntro title={t('nav.newCompany')} subtitle={t('nc.sub')} />

      {!canEdit ? (
        <div className="mb-3">
          <Notice tone="info">{t('gov.viewOnly')}</Notice>
        </div>
      ) : null}

      <fieldset disabled={!canEdit} className="contents">

      {error && (
        <div className="mb-3">
          <Notice tone="neg">{error}</Notice>
        </div>
      )}

      <Grid cols={3}>
        <Kpi label={t('nc.kpiSectors')} value={sectors.length} tone="teal" hint={t('nc.kpiSectorsHint')} />
        <Kpi label={t('nc.kpiBranches')} value={branches.filter((b) => b.nameEn.trim()).length} tone="info" />
        <Kpi label={t('nc.kpiMetrics')} value={sector ? (sector.metrics || []).length : 0} tone="pos" hint={t('nc.kpiMetricsHint')} />
      </Grid>

      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <Panel title={t('nc.company')} hint={t('nc.companyHint')}>
          <div className="grid gap-2">
            <label className="block">
              <span className="mb-1 block text-[10.5px] text-[var(--ink-soft)]">{t('nc.nameEn')}</span>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Cairo Grill House"
                className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-1.5 text-[12px]" />
            </label>
            <label className="block">
              <span className="mb-1 block text-[10.5px] text-[var(--ink-soft)]">{t('nc.nameAr')}</span>
              <input value={nameAr} onChange={(e) => setNameAr(e.target.value)} placeholder="كايرو جريل هاوس" dir="rtl"
                className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-1.5 text-[12px]" />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="mb-1 block text-[10.5px] text-[var(--ink-soft)]">{t('nc.currency')}</span>
                <input value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase())} maxLength={6}
                  className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-1.5 text-[12px]" />
              </label>
              <label className="block">
                <span className="mb-1 block text-[10.5px] text-[var(--ink-soft)]">{t('nc.sector')}</span>
                <select value={sectorId} onChange={(e) => setSectorId(e.target.value)}
                  className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-1.5 text-[12px]">
                  {sectors.map((s) => (
                    <option key={s.id} value={s.id}>{pick({ nameEn: s.name_en, nameAr: s.name_ar }, 'name')}</option>
                  ))}
                </select>
              </label>
            </div>
            {sector && (
              <div className="rounded-md border border-[var(--line)] bg-[var(--surface-2)] px-2 py-1.5 text-[10.5px] text-[var(--muted)]">
                {t('nc.sectorPreview', { n: (sector.metrics || []).length, unit: term.branch || 'branch' })}
              </div>
            )}
            <label className="flex items-center gap-2 text-[11.5px] text-[var(--ink-soft)]">
              <input type="checkbox" checked={seed} onChange={(e) => setSeed(e.target.checked)} />
              {t('nc.seed')}
            </label>
          </div>
        </Panel>

        <Panel
          title={t('nc.branches')}
          hint={t('nc.branchesHint', { unit: term.branch || 'branch' })}
          action={
            <button type="button" className="btn !h-7 !text-[11px]" onClick={() => setBranches([...branches, blankBranch()])}>
              <Plus size={11} />
              {t('nc.addBranch')}
            </button>
          }
        >
          <div className="space-y-2">
            {branches.map((b, i) => (
              <div key={i} className="grid grid-cols-[1fr_1fr_auto] gap-1.5">
                <input value={b.nameEn} placeholder={t('nc.branchNameEn')}
                  onChange={(e) => setBranches(branches.map((x, j) => (j === i ? { ...x, nameEn: e.target.value } : x)))}
                  className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-1 text-[11.5px]" />
                <input value={b.govEn} placeholder={t('nc.govEn')}
                  onChange={(e) => setBranches(branches.map((x, j) => (j === i ? { ...x, govEn: e.target.value } : x)))}
                  className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-1 text-[11.5px]" />
                <button type="button" className="btn !h-7 !px-2" onClick={() => setBranches(branches.filter((_, j) => j !== i))}>
                  <Trash2 size={11} />
                </button>
              </div>
            ))}
          </div>
        </Panel>

        <Panel title={t('nc.admin')} hint={t('nc.adminHint')}>
          <div className="grid gap-2">
            <label className="block">
              <span className="mb-1 block text-[10.5px] text-[var(--ink-soft)]">{t('nc.adminName')}</span>
              <input value={adminName} onChange={(e) => setAdminName(e.target.value)}
                className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-1.5 text-[12px]" />
            </label>
            <label className="block">
              <span className="mb-1 block text-[10.5px] text-[var(--ink-soft)]">{t('nc.adminEmail')}</span>
              <input value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} dir="ltr" placeholder="admin@company.com"
                className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-1.5 text-[12px]" />
            </label>
            <label className="block">
              <span className="mb-1 block text-[10.5px] text-[var(--ink-soft)]">{t('nc.adminPassword')}</span>
              <div className="flex gap-1.5">
                <input value={adminPass} onChange={(e) => setAdminPass(e.target.value)} dir="ltr"
                  className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-1.5 font-mono text-[11.5px]" />
                <button type="button" className="btn !h-8 !px-2 !text-[11px]" onClick={() => setAdminPass(password())}>
                  {t('nc.newPassword')}
                </button>
              </div>
            </label>
            <p className="text-[10.5px] leading-snug text-[var(--muted)]">{t('nc.adminNote')}</p>
          </div>
        </Panel>

        <Panel title={t('nc.summary')} hint={t('nc.summaryHint')}>
          <ul className="space-y-1 text-[11.5px] text-[var(--ink-soft)]">
            <li>• {t('nc.sumCompany')}: {name || '—'}</li>
            <li>• {t('nc.sector')}: {sector ? pick({ nameEn: sector.name_en, nameAr: sector.name_ar }, 'name') : '—'}</li>
            <li>• {t('nc.sumBranches')}: {branches.filter((b) => b.nameEn.trim()).length}</li>
            <li>• {t('nc.sumMetrics')}: {sector ? (sector.metrics || []).length : 0}</li>
            <li>• {t('nc.sumAdmin')}: {adminEmail || '—'}</li>
          </ul>
          <button type="button" className="btn btn-primary mt-3 !h-8 !text-[11.5px]" onClick={create}
            disabled={busy || !name.trim() || !adminEmail.trim() || !branches.some((b) => b.nameEn.trim())}>
            <Building2 size={12} />
            {busy ? t('nc.creating') : t('nc.create')}
          </button>
        </Panel>
      </div>
      </fieldset>
    </div>
  )
}

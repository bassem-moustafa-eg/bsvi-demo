import React, { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Download, FileText } from 'lucide-react'
import { Empty, PageIntro, Panel } from '../components/Ui'
import { NoAccess, Notice } from '../components/GovUi'
import { StatusPill } from '../components/FinRecord'
import { useLocale } from '../i18n/LocaleProvider'
import { useFinance } from '../data/FinanceProvider'
import { download } from '../lib/download'

export default function FinanceDocuments() {
  const { t, fmt, pick } = useLocale()
  const navigate = useNavigate()
  const { can, visibleEntries, operational } = useFinance()

  const files = useMemo(() => {
    const all = [...visibleEntries, ...operational]
    return all
      .flatMap((entry) =>
        (entry.attachments || []).map((file) => ({
          key: `${entry.id}-${file.url}`,
          url: file.url,
          name: file.name || file.url,
          entry,
        })),
      )
      .sort((a, b) => String(b.entry.updatedAt || '').localeCompare(String(a.entry.updatedAt || '')))
  }, [visibleEntries, operational])

  if (!can('financial.view') && !can('operations.view')) {
    return <NoAccess title={t('fc.noPermTitle')} hint={t('fc.noPermHint')} />
  }

  return (
    <div className="rise">
      <PageIntro title={t('fc.docsTitle')} subtitle={t('fc.docsSub')} />
      <Notice tone="info">{t('fc.docsPrivate')}</Notice>

      <Panel className="mt-3" bodyClass="!p-0" title={t('fc.docsTitle')} hint={t('fc.count', { n: files.length })}>
        {files.length === 0 ? (
          <Empty title={t('fc.docsEmpty')} hint={t('fc.evidenceNote')} />
        ) : (
          <div className="tbl-scroll">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{t('fc.attachments')}</th>
                  <th>{t('fc.colRef')}</th>
                  <th>{t('fc.colBranch')}</th>
                  <th>{t('fc.colStatus')}</th>
                  <th>{t('fc.colOwner')}</th>
                  <th className="text-end">{t('fc.download')}</th>
                </tr>
              </thead>
              <tbody>
                {files.map((file) => (
                  <tr key={file.key} data-clickable="true" onClick={() => navigate(`/finance/records`)}>
                    <td className="max-w-[260px]">
                      <span className="flex items-center gap-1.5 min-w-0">
                        <FileText size={12} className="text-[var(--muted)] shrink-0" />
                        <span className="truncate text-[11.5px] text-[var(--ink)]">{file.name}</span>
                      </span>
                    </td>
                    <td className="num text-[11.5px] text-[var(--navy)]">{file.entry.ref}</td>
                    <td className="text-[11px] text-[var(--muted)]">{file.entry.branchName || file.entry.branchId}</td>
                    <td>
                      <StatusPill status={file.entry.status} />
                    </td>
                    <td className="text-[11px] text-[var(--muted)]">{pick(file.entry, 'createdByName') || file.entry.createdBy}</td>
                    <td className="text-end">
                      <button
                        type="button"
                        className="btn !h-7 !text-[10.5px]"
                        onClick={async (e) => {
                          e.stopPropagation()
                          try {
                            await download.saveFile(file.url, file.name)
                          } catch {
                            window.open(file.url, '_blank', 'noreferrer')
                          }
                        }}
                      >
                        <Download size={11} /> {t('fc.download')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <p className="text-[10.5px] text-[var(--muted)] mt-2">{fmt.dateLabel(new Date().toISOString())} · {t('fc.demoNote')}</p>
    </div>
  )
}

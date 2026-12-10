import React, { useMemo } from 'react'
import { Cpu, ShieldCheck, ListChecks, Database } from 'lucide-react'
import { Card, Panel, PageIntro, Badge, Empty } from '../components/Ui'
import { useLiveShared } from '../lib/useLive'
import { useLocale } from '../i18n/LocaleProvider'
import { useGovernance } from '../data/GovernanceProvider'

const COVERAGE = [
  { en: 'Profit, revenue, margin and cost per client', ar: 'الربح والإيراد والهامش والتكلفة لكل عميل' },
  { en: 'Portfolio at risk and collections against tolerance', ar: 'مخاطر المحفظة والتحصيل مقابل الحدود المسموحة' },
  { en: 'Branch and governorate comparisons inside your scope', ar: 'مقارنات الفروع والمحافظات داخل نطاقك' },
  { en: 'Open action plans and stated impact', ar: 'خطط العمل المفتوحة وأثرها المعلن' },
  { en: 'Month-on-month movement of revenue and contribution', ar: 'تحرك الإيراد والمساهمة شهرًا بشهر' },
]

const GUARDRAILS = [
  {
    en: 'No request leaves the browser. The engine is a deterministic function over the rows already unlocked in your session.',
    ar: 'لا يغادر أي طلب المتصفح. المحرك دالة حتمية على الصفوف المفتوحة في جلستك.',
  },
  {
    en: 'Answers are computed by the same analytics layer the screens use, so a number in a reply matches the number on the screen.',
    ar: 'تُحسب الإجابات بنفس طبقة التحليل التي تستخدمها الشاشات، فالرقم في الرد يطابق الرقم في الشاشة.',
  },
  {
    en: 'Scope applies before the question is read: a branch manager can only be answered about their own branches.',
    ar: 'يُطبّق النطاق قبل قراءة السؤال: لا يُجاب مدير الفرع إلا عن فروعه.',
  },
  {
    en: 'Every question is written to the copilot ledger with its intent and period, and no question text is stored.',
    ar: 'كل سؤال يُسجَّل في سجل المساعد بنيته وفترته، دون تخزين نص السؤال.',
  },
]

export default function AiGateway() {
  const { t, lang, fmt } = useLocale()
  const { can } = useGovernance()
  const ledgerQ = useLiveShared('copilot_ledger', { order: '-ts', limit: 25 })
  const ledger = ledgerQ.data || []
  const L = (en, ar) => (lang === 'ar' ? ar : en)

  const stats = useMemo(() => {
    const total = ledger.length
    const answered = ledger.filter((r) => r.outcome === 'answered').length
    return { total, answered }
  }, [ledger])

  return (
    <div className="space-y-4">
      <PageIntro
        title={t('nav.aiGateway')}
        subtitle={L(
          'How the intelligence layer answers here: an on-device rules engine over the governed dataset, with the ledger that records its use.',
          'كيف يجيب محرك الذكاء هنا: محرك قواعد داخل الجهاز على مجموعة البيانات المحكومة، مع سجل يوثّق الاستخدام.',
        )}
      >
        <Badge tone="teal">{L('On-device engine', 'محرك داخل الجهاز')}</Badge>
      </PageIntro>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)]">
            <Cpu size={13} /> {L('Engine', 'المحرك')}
          </div>
          <div className="mt-1.5 text-[15px] font-semibold text-[var(--navy)]">{L('Rules v1', 'القواعد v1')}</div>
          <p className="mt-1 text-[11px] text-[var(--muted)]">
            {L('Deterministic, no model weights, no external call', 'حتمي، بلا أوزان نموذج ولا اتصال خارجي')}
          </p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)]">
            <Database size={13} /> {L('Data boundary', 'حدود البيانات')}
          </div>
          <div className="mt-1.5 text-[15px] font-semibold text-[var(--navy)]">{L('Session scope only', 'نطاق الجلسة فقط')}</div>
          <p className="mt-1 text-[11px] text-[var(--muted)]">
            {L('Rows are scoped before a question is evaluated', 'تُقيَّد الصفوف قبل تقييم السؤال')}
          </p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)]">
            <ListChecks size={13} /> {L('Ledger', 'السجل')}
          </div>
          <div className="mt-1.5 text-[15px] font-semibold text-[var(--navy)]">
            {fmt.num(stats.total)} {L('entries', 'مدخلًا')}
          </div>
          <p className="mt-1 text-[11px] text-[var(--muted)]">
            {L('Intent and period recorded, question text never stored', 'تُسجَّل النية والفترة، ولا يُخزَّن نص السؤال')}
          </p>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title={L('What it answers', 'ما يجيب عنه')} hint={L('Coverage of the current engine', 'تغطية المحرك الحالي')}>
          <ul className="space-y-2">
            {COVERAGE.map((c) => (
              <li key={c.en} className="flex items-start gap-2 text-[12.5px] leading-relaxed text-[var(--ink-soft)]">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-500" />
                {L(c.en, c.ar)}
              </li>
            ))}
          </ul>
        </Panel>

        <Panel
          title={L('Guardrails', 'الضوابط')}
          hint={L('Why an answer can be trusted and audited', 'لماذا يمكن الوثوق بالإجابة وتدقيقها')}
        >
          <ul className="space-y-2.5">
            {GUARDRAILS.map((g) => (
              <li key={g.en} className="flex items-start gap-2 text-[12px] leading-relaxed text-[var(--ink-soft)]">
                <ShieldCheck size={14} className="mt-0.5 shrink-0 text-teal-600" />
                {L(g.en, g.ar)}
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <Panel
        title={L('Copilot ledger', 'سجل المساعد')}
        hint={L('Most recent questions asked in this tenant', 'أحدث الأسئلة في هذه المؤسسة')}
        bodyClass="p-0"
      >
        {ledger.length === 0 ? (
          <div className="p-4">
            <Empty title={L('No questions recorded yet', 'لا توجد أسئلة مسجلة بعد')} hint={L('Ask the Copilot and the entry appears here.', 'اسأل المساعد وسيظهر المدخل هنا.')} />
          </div>
        ) : (
          <div className="tbl-scroll">
            <table className="tbl">
              <thead>
                <tr>
                  <th>{L('When', 'الوقت')}</th>
                  <th>{L('Period', 'الفترة')}</th>
                  <th>{L('Intent', 'النية')}</th>
                  <th>{L('Outcome', 'النتيجة')}</th>
                  <th>{L('Engine', 'المحرك')}</th>
                </tr>
              </thead>
              <tbody>
                {ledger.map((row) => (
                  <tr key={row.id}>
                    <td className="num whitespace-nowrap">{fmt.dateLabel(row.ts)}</td>
                    <td className="num">{row.period || '—'}</td>
                    <td>{row.intent || '—'}</td>
                    <td>
                      <Badge tone={row.outcome === 'answered' ? 'pos' : 'neutral'}>{row.outcome || '—'}</Badge>
                    </td>
                    <td className="text-[11.5px] text-[var(--muted)]">{row.engine || 'rules-v1'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  )
}

import { lazy, Suspense, useId, useState } from 'react'
import { ChevronDown, ListChecks } from 'lucide-react'
import { useTypedTranslation } from '@/locales/use-typed-translation'
import { usePercentageBars } from '@/components/chat/use-percentage-bars'
import '@/styles/typography.css'
import { FileKindTile } from '@/components/patterns/file-kind-tile'
import { Button } from '@/components/ui/button'
import { useAppearance } from '@/themes'

const Report = lazy(async () => ({
  default: (await import('@/components/chat/message-parts')).MessageParts,
}))

const releaseCondition = 'recall >= 0.90 && p95_ms <= 2000'

/** Local example only. Changes to the workspace should keep the open source in view. */
export function AppearancePreview({ language }: { language: string }) {
  const { preset, reading } = useAppearance()
  const { t } = useTypedTranslation('appearance')
  const seconds = new Intl.NumberFormat(language, {
    style: 'unit',
    unit: 'second',
  })
  const table = usePercentageBars(language)
  const descriptionId = useId()
  const sourceId = useId()
  const followUpId = useId()
  const { t: doc } = useTypedTranslation('chat.aiWorkspace')
  const [report, setReport] = useState<'chat' | 'report' | 'visuals'>('chat')
  const [showSource, setShowSource] = useState(false)
  const [showFollowUp, setShowFollowUp] = useState(false)
  return (
    <section
      aria-label={t('preview')}
      aria-describedby={descriptionId}
      className="min-w-0 overflow-hidden rounded-radius-xl border border-line bg-surface shadow-elevation-low @min-[49rem]:sticky @min-[49rem]:top-0"
    >
      <div className="flex flex-wrap items-center justify-between gap-space-xs border-b border-line-subtle px-space-md py-space-base">
        <h2 className="text-sm font-semibold">{t('preview')}</h2>
        <span id={descriptionId} className="sr-only">
          {t('previewDescription')}
        </span>
        <span className="rounded-radius-md bg-accent-soft px-space-sm py-space-2xs text-xs text-accent-fg">
          {t(`presets.${preset}.name`)} · {t(`styles.${reading}.name`)}
        </span>
      </div>
      <fieldset
        className="flex min-w-0 flex-wrap gap-space-xs px-space-md pt-space-base"
        aria-label={t('previewDescription')}
      >
        {(['chat', 'report', 'visuals'] as const).map((long) => (
          <Button
            key={String(long)}
            variant={report === long ? 'secondary' : 'ghost'}
            size="sm"
            aria-pressed={report === long}
            onClick={() => setReport(long)}
          >
            {long === 'visuals'
              ? doc('document.visuals')
              : long === 'report'
                ? t('sample.report')
                : t('sample.summary')}
          </Button>
        ))}
      </fieldset>
      {report !== 'chat' && (
        <div className="p-space-md">
          <Suspense fallback={<p>{t('previewDetail')}</p>}>
            <Report
              key={report}
              run={{ phase: 'completed' }}
              onViewReference={() => {}}
              content={
                report === 'visuals'
                  ? [
                      '## ' + doc('document.example'),
                      doc('document.overview'),
                      '### ' + doc('document.metrics'),
                      [
                        [
                          doc('document.round'),
                          doc('document.recall'),
                          doc('document.precision'),
                        ].join(' | '),
                        '--- | --- | ---',
                        '01 | 72% | 86%',
                        '02 | 79% | 89%',
                        '03 | 85% | 87%',
                        '04 | 92% | 91%',
                      ].join('\n'),
                      '### ' + doc('document.options'),
                      [
                        [
                          doc('document.plan'),
                          doc('document.use'),
                          doc('document.cost'),
                          doc('document.output'),
                        ].join(' | '),
                        '--- | --- | --- | ---',
                        [
                          doc('document.keyword'),
                          doc('document.exact'),
                          doc('document.low'),
                          doc('document.passages'),
                        ].join(' | '),
                        [
                          doc('document.hybrid'),
                          doc('document.semantic'),
                          doc('document.medium'),
                          doc('document.passages'),
                        ].join(' | '),
                      ].join('\n'),
                      '### ' + doc('document.schedule'),
                      [
                        [
                          doc('document.date'),
                          doc('document.event'),
                          doc('document.detail'),
                        ].join(' | '),
                        '--- | --- | ---',
                        [
                          '2026-12-01',
                          doc('document.baseline'),
                          doc('document.dataset'),
                        ].join(' | '),
                        [
                          '2026-12-08',
                          doc('document.trial'),
                          doc('document.observe'),
                        ].join(' | '),
                        [
                          '2026-12-15',
                          doc('document.review'),
                          doc('document.threshold'),
                        ].join(' | '),
                      ].join('\n'),
                    ].join('\n\n')
                  : [
                      '## ' + t('previewAnswer'),
                      t('previewDetail'),
                      '## ' + t('sample.risk'),
                      '> [!WARNING]\n> ' + t('previewCalculation'),
                      '## ' + t('sample.actions'),
                      [
                        '- [x] ' + t('sample.recall'),
                        '- [ ] ' + t('sample.cache'),
                        '- [ ] ' + t('sample.latency'),
                      ].join('\n'),
                    ].join('\n\n')
              }
            />
          </Suspense>
        </div>
      )}
      <div hidden={report !== 'chat'} className="space-y-space-md p-space-md">
        <p className="ml-auto w-fit max-w-[90%] rounded-radius-xl rounded-br-radius-sm bg-accent-soft px-space-base py-space-sm text-sm text-fg">
          {t('previewQuestion')}
        </p>
        <div className="space-y-space-sm">
          <p className="flex items-center gap-space-xs text-xs text-fg-muted">
            <ListChecks className="size-icon-sm text-ai-fg" aria-hidden />
            {t('previewTrace')}
          </p>
          <div className="markdown-content prose text-base text-fg">
            <h3 className="text-lg">{t('previewAnswer')}</h3>
            <p>{t('previewDetail')}</p>
            <div className="overflow-x-auto [&>table]:my-0">
              <table ref={table} className="text-sm tabular-nums">
                <thead>
                  <tr>
                    <th scope="col">{t('previewTable.version')}</th>
                    <th scope="col">{t('previewTable.recall')}</th>
                    <th scope="col">{t('previewTable.latency')}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>{t('previewTable.before')}</td>
                    <td>78%</td>
                    <td>{seconds.format(1.8)}</td>
                  </tr>
                  <tr>
                    <td>{t('previewTable.after')}</td>
                    <td>92%</td>
                    <td>{seconds.format(2.4)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="h-auto bg-citation-bg whitespace-normal text-citation-fg hover:bg-citation-bg-hover"
            leftIcon={<FileKindTile name="pdf" size="xs" />}
            aria-expanded={showSource}
            aria-controls={sourceId}
            onClick={() => setShowSource(!showSource)}
          >
            {t('previewSource')}
          </Button>
          <blockquote
            id={sourceId}
            hidden={!showSource}
            className="space-y-space-xs rounded-radius-lg bg-sunken p-space-base text-sm"
          >
            <p className="text-xs text-fg-muted">{t('previewDocument')}</p>
            <mark className="bg-highlight-bg text-highlight-fg">
              {t('previewSourceDetail')}
            </mark>
          </blockquote>
          <details className="group/code">
            <summary className="flex w-fit cursor-pointer list-none items-center gap-space-xs rounded-radius-sm text-xs text-fg-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-line-focus">
              <ChevronDown
                className="size-icon-xs group-open/code:rotate-180"
                aria-hidden
              />
              {t('previewCode')}
            </summary>
            <pre className="mt-space-sm overflow-x-auto rounded-radius-lg bg-code-bg p-space-base text-xs text-code-fg">
              <code>{releaseCondition}</code>
            </pre>
          </details>
        </div>
        <div className="space-y-space-sm border-t border-line-subtle pt-space-base">
          <Button
            size="sm"
            className="group h-auto rounded-radius-full whitespace-normal"
            aria-expanded={showFollowUp}
            aria-controls={followUpId}
            onClick={() => setShowFollowUp(!showFollowUp)}
            rightIcon={
              <ChevronDown
                className="size-icon-sm group-aria-expanded:rotate-180"
                aria-hidden
              />
            }
          >
            {t('previewFollowUp')}
          </Button>
          <p
            id={followUpId}
            hidden={!showFollowUp}
            className="[font-family:var(--font-reading)] text-base leading-(--reading-line-height) text-fg"
          >
            {t('previewCalculation')}
          </p>
        </div>
      </div>
    </section>
  )
}

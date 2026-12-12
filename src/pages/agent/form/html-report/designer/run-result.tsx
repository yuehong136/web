/** 结果在独立预览层展示。返回时由上层保留输入和焦点。 */
import { ArrowLeft, Download, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { ReportFrame } from '../report-frame'
import type { ReportSchema } from '../types'
import { downloadReportSchema } from './skeleton-io'

interface RunResultProps {
  schema: ReportSchema
  failedRegions: number
  failedSections: number
  /** 退回输入态(保留对话框,不销毁) */
  onBack: () => void
  /** 关闭整个试运行,回到画布 */
  onClose: () => void
}

export function RunResult({
  schema,
  failedRegions,
  failedSections,
  onBack,
  onClose,
}: RunResultProps) {
  const { t } = useTranslation()
  const hasWarn = failedRegions > 0 || failedSections > 0
  return (
    <div className="absolute inset-0 z-20 flex flex-col bg-surface">
      <div className="flex shrink-0 flex-wrap items-center gap-space-sm border-b border-line px-space-base py-space-sm">
        <span className="text-sm font-medium text-fg">
          {t('flow.htmlReportRunResult', 'Trial run result')}
        </span>
        {hasWarn && (
          <span className="text-xs text-warning-fg">
            {failedRegions > 0 &&
              t('flow.htmlReportRunRegionFailed', {
                count: failedRegions,
                defaultValue:
                  '{{count}} generative region(s) could not be expanded',
              })}
            {failedRegions > 0 && failedSections > 0 && ' · '}
            {failedSections > 0 &&
              t('flow.htmlReportRunPartial', {
                count: failedSections,
                defaultValue: '{{count}} section(s) could not be filled',
              })}
          </span>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-space-xs">
          <Button
            type="button"
            variant="outline"
            size="sm"
            leftIcon={<ArrowLeft className="size-icon-sm" />}
            onClick={onBack}
          >
            {t('flow.htmlReportRunBack', 'Back to inputs')}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            leftIcon={<Download className="size-icon-sm" />}
            onClick={() => downloadReportSchema(schema)}
          >
            {t('flow.htmlReportRunExportStructure', 'Export structure')}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            aria-label={t('common.close', 'Close')}
          >
            <X className="size-icon-sm" />
          </Button>
        </div>
      </div>
      <div className="min-h-0 flex-1">
        <ReportFrame
          schema={schema}
          title={t('flow.htmlReportRunResult', 'Trial run result')}
        />
      </div>
    </div>
  )
}

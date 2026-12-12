/**
 * 「AI 从报告文本生成骨架」对话框:选模型 + 粘贴报告全文 → 流式生成 → 回写草稿。
 * 产物是组件骨架(SkeletonSchema),生成成功后由父组件 reset 整个画布。
 */
import { ReportTaskDialog } from '../report-task-dialog'
import { Loader2, Sparkles } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useChatModelOptions } from '@/hooks/use-llm-request'
import { SegmentedControl } from '@/components/ui/segmented-control'
import type { SkeletonSchema } from '../../types'
import { ModelSelect } from './model-select'
import { useGenerateSkeleton } from './use-generate-skeleton'

interface AiSkeletonDialogProps {
  open: boolean
  /** 当前画布是否已有内容(决定是否提示「将被替换」) */
  hasContent: boolean
  onGenerated: (skeleton: SkeletonSchema) => void
  onClose: () => void
}

export function AiSkeletonDialog({
  open,
  hasContent,
  onGenerated,
  onClose,
}: AiSkeletonDialogProps) {
  const { t } = useTranslation()
  const sourceId = useId()
  const sourceRef = useRef<HTMLTextAreaElement>(null)
  const { options, knownOptions, isLoading, isError, refetch } =
    useChatModelOptions()
  const [text, setText] = useState('')
  const [model, setModel] = useState('')
  const [mode, setMode] = useState<'detailed' | 'layout'>('detailed')
  const modeLabelId = useId()

  const { generate, cancel, status, progress, error } = useGenerateSkeleton(
    (skeleton) => {
      toast.success(t('flow.htmlReportAiSuccess', 'Skeleton generated'))
      onGenerated(skeleton)
    },
    mode,
  )
  const busy = status === 'outline' || status === 'sections'

  // 模型清单到达后默认选首个
  {
    if (!isError && !isLoading && !model && options.length > 0)
      setModel(options[0].value)
  }

  // 失败时 toast(内联文案同时保留)
  useEffect(() => {
    if (status !== 'error' || !error) return
    toast.error(
      error === 'parse'
        ? t(
            'flow.htmlReportAiErrorParse',
            'Could not parse the model output, please try again',
          )
        : t('flow.htmlReportAiErrorGeneric', 'Generation failed'),
    )
  }, [status, error, t])

  if (!open) return null

  const close = () => {
    if (busy) cancel()
    onClose()
  }

  const handleGenerate = () => {
    if (!text.trim()) {
      toast.error(
        t('flow.htmlReportAiEmpty', 'Please paste the report text first'),
      )
      return
    }
    if (model) generate(text, model)
  }

  return (
    <ReportTaskDialog
      title={t('flow.htmlReportAiDialogTitle', 'Generate from report text')}
      description={t(
        'flow.htmlReportAiDialogDesc',
        'Paste a complete report; the model builds a reusable template structure for you.',
      )}
      busy={busy}
      onClose={close}
      sourceRef={sourceRef}
    >
      <div className="min-h-0 flex-1 space-y-space-md overflow-auto px-space-lg pb-space-md">
        <div className="space-y-space-xs">
          <p className="text-xs text-fg-muted">
            {t('flow.htmlReportAiModel', 'Model')}
          </p>
          <ModelSelect
            ariaLabel={t('flow.htmlReportAiModel', 'Model')}
            value={model}
            options={options}
            knownOptions={knownOptions}
            loading={isLoading}
            error={isError}
            onRetry={refetch}
            disabled={busy || isLoading || options.length === 0}
            placeholder={t(
              'flow.htmlReportAiModelEmpty',
              'No chat model available',
            )}
            onChange={setModel}
          />
        </div>

        <div className="space-y-space-xs">
          <Label id={modeLabelId} className="text-xs text-fg-muted">
            {t('flow.htmlReportAiExtractionMode', 'Extraction mode')}
          </Label>
          <SegmentedControl
            fullWidth
            disabled={busy}
            aria-labelledby={modeLabelId}
            value={mode}
            onValueChange={setMode}
            options={[
              {
                value: 'detailed',
                label: t('flow.htmlReportAiModeDetailed', 'Detailed semantics'),
              },
              {
                value: 'layout',
                label: t('flow.htmlReportAiModeLayout', 'Layout first'),
              },
            ]}
          />
          <p className="text-xs text-fg-subtle">
            {mode === 'layout'
              ? t(
                  'flow.htmlReportAiModeLayoutHelp',
                  'Keeps only the layout; each block becomes a generative region (role + component) re-derived per subject — best for reusing one layout across subjects.',
                )
              : t(
                  'flow.htmlReportAiModeDetailedHelp',
                  'Concrete blocks with titles and labels taken from the sample and kept fixed — best for the same subject with new data.',
                )}
          </p>
        </div>

        <div className="space-y-space-xs">
          <Label htmlFor={sourceId} className="text-xs text-fg-muted">
            {t('flow.htmlReportAiSource', 'Report text')}
          </Label>
          <Textarea
            id={sourceId}
            ref={sourceRef}
            rows={12}
            value={text}
            disabled={busy}
            placeholder={t(
              'flow.htmlReportAiSourcePlaceholder',
              'Paste the full report text here…',
            )}
            onChange={(e) => setText(e.target.value)}
          />
        </div>

        {hasContent && !busy && (
          <p className="text-xs text-warning-fg">
            {t(
              'flow.htmlReportAiReplaceWarn',
              'Generating will replace the current canvas content',
            )}
          </p>
        )}

        {busy && (
          <output className="flex items-center gap-space-xs text-xs text-fg-subtle">
            <Loader2 className="size-icon-sm animate-spin" />
            <span>
              {progress.phase === 'sections' && progress.total > 0
                ? t('flow.htmlReportAiSectionProgress', {
                    current: progress.current,
                    total: progress.total,
                    defaultValue: 'Building section {{current}}/{{total}}…',
                  })
                : t('flow.htmlReportAiOutlining', 'Planning sections…')}
            </span>
          </output>
        )}

        {status === 'error' && error && (
          <p className="text-xs text-danger-fg" role="alert">
            {error === 'parse'
              ? t(
                  'flow.htmlReportAiErrorParse',
                  'Could not parse the model output, please try again',
                )
              : t('flow.htmlReportAiErrorGeneric', 'Generation failed')}
          </p>
        )}
      </div>

      <div className="flex shrink-0 items-center justify-end gap-space-sm border-t border-line-subtle px-space-lg py-space-base">
        {busy ? (
          <Button type="button" variant="outline" size="sm" onClick={cancel}>
            {t('flow.htmlReportAiCancel', 'Cancel')}
          </Button>
        ) : (
          <Button type="button" variant="ghost" size="sm" onClick={close}>
            {t('common.close', 'Close')}
          </Button>
        )}
        <Button
          type="button"
          variant="default"
          size="sm"
          disabled={busy || !text.trim() || !model}
          leftIcon={
            busy ? (
              <Loader2 className="size-icon-sm animate-spin" />
            ) : (
              <Sparkles className="size-icon-sm" />
            )
          }
          onClick={handleGenerate}
        >
          {busy
            ? t('flow.htmlReportAiGenerating', 'Generating…')
            : t('flow.htmlReportAiRun', 'Generate')}
        </Button>
      </div>
    </ReportTaskDialog>
  )
}

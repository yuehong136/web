/**
 * Designer「试运行」对话框:选模型 + 粘样本源料(+ 若骨架引用了变量则填样本值)→ 逐节
 * 调 LLM 真填值 → 用 ReportFrame 出一份真报告。验证骨架到报告的整条链路,不写回画布。
 */
import { ReportPreviewDialog, ReportTaskDialog } from './report-task-dialog'
import { Loader2, Play } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useChatModelOptions } from '@/hooks/use-llm-request'
import type { SkeletonSchema } from '../types'
import { ModelSelect } from './ai-skeleton/model-select'
import { RunResult } from './run-result'
import { useRunFill } from './use-run-fill'

interface RunDialogProps {
  open: boolean
  skeleton: SkeletonSchema
  /** 节点配置的填充模型(`name@provider`):试运行默认选它 */
  llmId?: string
  /** 节点配置的生成温度:试运行用它发起请求 */
  temperature?: number
  onClose: () => void
}

export function RunDialog({
  open,
  skeleton,
  llmId,
  temperature,
  onClose,
}: RunDialogProps) {
  const { t } = useTranslation()
  const sourceId = useId()
  const sourceRef = useRef<HTMLTextAreaElement>(null)
  const { options, knownOptions, isLoading, isError, refetch } =
    useChatModelOptions()
  const [model, setModel] = useState('')
  const [text, setText] = useState('')
  const [samples, setSamples] = useState<Record<string, string>>({})
  const {
    run,
    cancel,
    status,
    progress,
    result,
    failedSections,
    failedRegions,
  } = useRunFill()
  const busy = status === 'running'
  const showResult = status === 'done' && result !== null

  // 骨架里被 variable 引用到的上游变量(当前 Inspector 未开放 variable,通常为空)
  const variableRefs = useMemo(() => {
    const refs = new Set<string>()
    for (const section of skeleton.sections) {
      for (const block of section.blocks) {
        for (const directive of Object.values(block.fieldDirectives ?? {})) {
          if (directive.mode === 'variable' && directive.ref) {
            refs.add(directive.ref)
          }
        }
      }
    }
    return [...refs]
  }, [skeleton])

  // 保留节点的原始模型引用；仅未配置时选择第一个可用模型。
  {
    if (!isError && !isLoading && !model && options.length > 0) {
      setModel(llmId || options[0].value)
    }
  }

  // 关闭时复位(取消在途流、回到表单态)
  useEffect(() => {
    if (!open) cancel()
  }, [open, cancel])

  useEffect(() => {
    if (status === 'error') {
      toast.error(t('flow.htmlReportRunError', 'Trial run failed'))
    }
  }, [status, t])

  if (!open) return null

  const handleRun = () => {
    if (!text.trim()) {
      toast.error(
        t('flow.htmlReportRunEmpty', 'Paste some sample source text first'),
      )
      return
    }
    if (!model) return
    run({
      skeleton,
      sourceText: text,
      llmName: model,
      temperature,
      resolveRef: (ref) => samples[ref],
    })
  }

  return (
    <ReportTaskDialog
      title={t('flow.htmlReportRunTitle', 'Trial run')}
      description={t(
        'flow.htmlReportRunDesc',
        'Fill the template with sample input to preview a real report.',
      )}
      busy={busy}
      onClose={onClose}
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
          <Label htmlFor={sourceId} className="text-xs text-fg-muted">
            {t('flow.htmlReportRunSource', 'Sample source text')}
          </Label>
          <Textarea
            id={sourceId}
            ref={sourceRef}
            rows={10}
            value={text}
            disabled={busy}
            placeholder={t(
              'flow.htmlReportRunSourcePlaceholder',
              'Paste sample upstream text the model should fill from…',
            )}
            onChange={(e) => setText(e.target.value)}
          />
        </div>

        {variableRefs.length > 0 && (
          <div className="space-y-space-xs">
            <Label className="text-xs text-fg-muted">
              {t('flow.htmlReportRunVariables', 'Sample variable values')}
            </Label>
            {variableRefs.map((ref) => (
              <div key={ref} className="flex items-center gap-space-xs">
                <code className="shrink-0 text-xs text-fg-subtle">{ref}</code>
                <Input
                  aria-label={ref}
                  inputSize="sm"
                  value={samples[ref] ?? ''}
                  disabled={busy}
                  onChange={(e) =>
                    setSamples((prev) => ({
                      ...prev,
                      [ref]: e.target.value,
                    }))
                  }
                />
              </div>
            ))}
          </div>
        )}

        {busy && (
          <output className="flex items-center gap-space-xs text-xs text-fg-subtle">
            <Loader2 className="size-icon-sm animate-spin" />
            <span>
              {progress.total === 0
                ? t('flow.htmlReportRunStarting', 'Starting…')
                : progress.phase === 'expand'
                  ? t('flow.htmlReportRunExpanding', {
                      current: progress.current,
                      total: progress.total,
                      defaultValue:
                        'Expanding generative region {{current}}/{{total}}…',
                    })
                  : t('flow.htmlReportRunProgress', {
                      current: progress.current,
                      total: progress.total,
                      defaultValue: 'Filling section {{current}}/{{total}}…',
                    })}
            </span>
          </output>
        )}

        {status === 'error' && (
          <p className="text-xs text-danger-fg" role="alert">
            {t('flow.htmlReportRunError', 'Trial run failed')}
          </p>
        )}
      </div>

      <div className="flex shrink-0 items-center justify-end gap-space-sm border-t border-line-subtle px-space-lg py-space-base">
        {busy ? (
          <Button type="button" variant="outline" size="sm" onClick={cancel}>
            {t('flow.htmlReportAiCancel', 'Cancel')}
          </Button>
        ) : (
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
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
              <Play className="size-icon-sm" />
            )
          }
          onClick={handleRun}
        >
          {busy
            ? t('flow.htmlReportRunRunning', 'Running…')
            : t('flow.htmlReportRunStart', 'Run')}
        </Button>
      </div>
      {showResult && (
        <ReportPreviewDialog
          title={t('flow.htmlReportRunResult', 'Trial run result')}
          onClose={cancel}
        >
          <RunResult
            schema={result}
            failedRegions={failedRegions}
            failedSections={failedSections}
            onBack={cancel}
            onClose={onClose}
          />
        </ReportPreviewDialog>
      )}
    </ReportTaskDialog>
  )
}

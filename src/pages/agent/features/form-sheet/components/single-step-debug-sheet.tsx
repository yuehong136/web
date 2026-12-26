import { useCallback, useMemo, useState } from 'react'
import { Badge, badgeLook } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { useDebugSingle } from '@/hooks/use-agent-request'
import { cn } from '@/lib/utils'
import { toast } from '@/lib/toast'
import {
  Activity,
  AlertCircle,
  Braces,
  CheckCircle2,
  FileText,
  Wrench,
  X,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import DebugContent from '../../../debug-content'
import useGraphStore from '../../../store'
import type { BeginQuery } from '../../../types'
import { coerceBeginInputOrder } from '../../../utils/begin-input-order'
import {
  deserializeCodeOutputContract,
  serializeCodeOutputContract,
} from '../../../utils/code-outputs'
import { TraceJsonViewer } from '../../trace-workbench/components/trace-json-viewer'
import { useSavedInputForm } from '../use-saved-input-form'
import {
  CodeExecDebugStatus,
  groupCodeExecDebugOutput,
  shouldUseCodeExecDebugLayout,
} from '../utils'
import { CodeExecAttachmentList } from './code-exec-attachment-list'

interface SingleStepDebugSheetProps {
  open: boolean
  canvasId?: string
  componentId?: string
  onClose: () => void
}

interface DebugResponseLike {
  retcode?: number
  code?: number
  ok?: boolean
  retmsg?: string
  message?: string
  [key: string]: unknown
}

interface DebugDataEnvelope {
  data?: unknown
  retcode?: number
  code?: number
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function resolveDebugPayload(result: unknown) {
  if (!isRecord(result)) {
    return result
  }

  const envelope = result as DebugDataEnvelope
  const looksLikeEnvelope =
    typeof envelope.retcode === 'number' || typeof envelope.code === 'number'

  if (looksLikeEnvelope && 'data' in envelope) {
    return envelope.data
  }

  return result
}

function getCodeExecPayloadError(result: unknown) {
  const payload = resolveDebugPayload(result)

  if (!isRecord(payload)) {
    return ''
  }

  const error = payload._ERROR

  return typeof error === 'string' ? error.trim() : ''
}

function DebugMetric({
  label,
  value,
  tone = 'default',
}: {
  label: string
  value?: string
  tone?: 'default' | 'success' | 'error'
}) {
  return (
    <div
      className={cn(
        'min-w-0 rounded-radius-md border bg-surface px-space-sm py-space-xs',
        tone === 'success' && 'border-success-line',
        tone === 'error' && 'border-danger-line',
        tone === 'default' && 'border-line-subtle',
      )}
    >
      <div className="text-xs leading-5 text-fg-subtle">{label}</div>
      <div className="truncate text-sm font-semibold text-fg">
        {value || '-'}
      </div>
    </div>
  )
}

function CodeExecErrorPanel({
  grouped,
  onApplyActualType,
}: {
  grouped: ReturnType<typeof groupCodeExecDebugOutput>
  onApplyActualType: () => void
}) {
  const { t } = useTranslation()
  const canApplyActualType =
    grouped.status === CodeExecDebugStatus.ContractError &&
    Boolean(grouped.suggestedType)

  if (!grouped.errorMessage) {
    return null
  }

  return (
    <section className="rounded-radius-lg border border-danger-line bg-danger-soft p-space-base">
      <div className="flex items-start gap-space-sm">
        <AlertCircle className="mt-0.5 size-4 shrink-0 text-danger-fg" />
        <div className="min-w-0 flex-1 space-y-space-sm">
          <div>
            <h5 className="text-sm font-semibold text-danger-fg">
              {grouped.status === CodeExecDebugStatus.ContractError
                ? t('flow.codeContractError', 'Return type mismatch')
                : t('flow.codeExecutionError', 'Execution error')}
            </h5>
            <p className="text-sm leading-6 break-words text-danger-fg">
              {grouped.errorMessage}
            </p>
          </div>

          {grouped.contractMismatch ? (
            <div className="grid gap-space-sm sm:grid-cols-2">
              <DebugMetric
                label={t('flow.expectedType', 'Expected type')}
                value={grouped.contractMismatch.expectedType}
                tone="error"
              />
              <DebugMetric
                label={t('flow.actualType', 'Actual type')}
                value={grouped.contractMismatch.actualType}
                tone="error"
              />
            </div>
          ) : null}

          {canApplyActualType ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-space-xs"
              onClick={onApplyActualType}
            >
              <Wrench className="size-4" />
              {t(
                'flow.applyActualCodeOutputType',
                'Use actual type: {{type}}',
                { type: grouped.suggestedType },
              )}
            </Button>
          ) : null}
        </div>
      </div>
    </section>
  )
}

function CodeExecDebugInspector({
  result,
  componentId,
}: {
  result: unknown
  componentId?: string
}) {
  const { t } = useTranslation()
  const node = useGraphStore((state) => state.getNode(componentId))
  const updateNodeForm = useGraphStore((state) => state.updateNodeForm)
  const debugPayload = resolveDebugPayload(result)
  const debugData = isRecord(debugPayload) ? debugPayload : undefined
  const formData = isRecord(node?.data?.form)
    ? (node?.data?.form as { outputs?: Record<string, { type?: string }> })
    : undefined
  const { contract } = useMemo(
    () => deserializeCodeOutputContract(formData),
    [formData],
  )
  const grouped = useMemo(
    () => groupCodeExecDebugOutput(debugData, contract),
    [contract, debugData],
  )
  const hasError =
    grouped.status === CodeExecDebugStatus.ExecutionError ||
    grouped.status === CodeExecDebugStatus.ContractError
  const hasPayload = grouped.status !== CodeExecDebugStatus.Empty

  const handleApplyActualType = useCallback(() => {
    if (!componentId || !grouped.suggestedType) {
      return
    }

    updateNodeForm(
      componentId,
      serializeCodeOutputContract({
        name: contract.name,
        type: grouped.suggestedType,
      }),
      ['outputs'],
    )
    toast.success(
      t('flow.codeOutputTypeUpdated', 'Output type updated to {{type}}', {
        type: grouped.suggestedType,
      }),
    )
  }, [componentId, contract.name, grouped.suggestedType, t, updateNodeForm])

  return (
    <div className="mt-space-md space-y-space-base">
      <section
        className={cn(
          'rounded-radius-lg border bg-sunken p-space-base',
          hasError ? 'border-danger-line' : 'border-line-subtle',
        )}
      >
        <div className="mb-space-base flex items-start justify-between gap-space-base">
          <div className="flex min-w-0 items-start gap-space-sm">
            <span
              className={cn(
                'mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-radius-md',
                hasError
                  ? 'bg-danger-soft text-danger-fg'
                  : 'bg-success-soft text-success-fg',
              )}
            >
              {hasError ? (
                <AlertCircle className="size-4" />
              ) : (
                <CheckCircle2 className="size-4" />
              )}
            </span>
            <div className="min-w-0">
              <h4 className="text-base font-semibold text-fg">
                {t('flow.codeRunInspector', 'Code run inspector')}
              </h4>
              <p className="text-sm leading-6 text-fg-muted">
                {t(
                  'flow.codeRunInspectorTip',
                  'Business value, type metadata, logs, and raw payload from this run.',
                )}
              </p>
            </div>
          </div>
          <Badge {...badgeLook(hasError ? 'destructive' : 'success')}>
            {hasError
              ? t('flow.failed', 'Failed')
              : hasPayload
                ? t('flow.succeeded', 'Succeeded')
                : t('flow.empty', 'Empty')}
          </Badge>
        </div>

        <div className="grid gap-space-sm sm:grid-cols-2">
          <DebugMetric
            label={t('flow.businessOutput', 'Business output')}
            value={grouped.businessOutputName}
          />
          <DebugMetric
            label={t('flow.expectedType', 'Expected type')}
            value={grouped.expectedType}
          />
          <DebugMetric
            label={t('flow.actualType', 'Actual type')}
            value={grouped.actualType}
            tone={hasError ? 'error' : 'success'}
          />
          <DebugMetric
            label={t('flow.resultStatus', 'Status')}
            value={
              hasError
                ? t('flow.error', 'Error')
                : hasPayload
                  ? t('flow.ready', 'Ready')
                  : t('flow.empty', 'Empty')
            }
            tone={hasError ? 'error' : 'success'}
          />
        </div>
      </section>

      <CodeExecErrorPanel
        grouped={grouped}
        onApplyActualType={handleApplyActualType}
      />

      {grouped.hasBusinessOutput ? (
        <TraceJsonViewer
          title={t('flow.businessOutputValue', 'Business output value')}
          value={grouped.businessOutputValue}
          emptyLabel={t('flow.emptyValue', 'No value')}
          icon={Braces}
          height={260}
        />
      ) : null}

      <CodeExecAttachmentList attachments={grouped.attachments} />

      <TraceJsonViewer
        title={t('flow.rawResult', 'Raw result')}
        value={grouped.rawResult}
        emptyLabel={t('flow.emptyValue', 'No value')}
        icon={Activity}
        height={260}
      />
      <TraceJsonViewer
        title={t('flow.content', 'Content')}
        value={grouped.content}
        emptyLabel={t('flow.noContent', 'No content')}
        icon={FileText}
        height={220}
      />
      <TraceJsonViewer
        title={t('flow.systemOutputs', 'System outputs')}
        value={grouped.systemOutputs}
        emptyLabel={t('flow.noSystemOutputs', 'No system outputs')}
        icon={Activity}
        height={260}
      />
      <TraceJsonViewer
        title={t('flow.rawComponentOutput', 'Raw component output')}
        value={debugPayload}
        emptyLabel={t('flow.emptyValue', 'No value')}
        icon={FileText}
        height={360}
      />
    </div>
  )
}

function transferInputsArrayToObject(inputs: BeginQuery[] = []) {
  return inputs.reduce<Record<string, Omit<BeginQuery, 'key'>>>(
    (result, item, index) => {
      if (!item.key) {
        return result
      }

      const { key, ...rest } = item
      result[key] = {
        ...rest,
        order: coerceBeginInputOrder(rest.order) ?? index,
      }
      return result
    },
    {},
  )
}

export function SingleStepDebugSheet({
  open,
  canvasId,
  componentId,
  onClose,
}: SingleStepDebugSheetProps) {
  const { t } = useTranslation()
  const inputs = useSavedInputForm(open, canvasId, componentId)
  const { debugSingle, isLoading } = useDebugSingle()
  // The panel stays mounted for the next node, whose run this is not.
  const [run, setRun] = useState<{
    componentId: string
    response?: unknown
    failed?: boolean
  }>()
  const shown = run?.componentId === componentId ? run : undefined
  const result = shown?.response
  const nodeLabel = useGraphStore(
    (state) => state.getNode(componentId)?.data?.label,
  )
  const shouldUseCodeExecLayout = shouldUseCodeExecDebugLayout(nodeLabel)

  const handleRunDebug = async (nextValues: BeginQuery[]) => {
    if (!canvasId || !componentId) {
      toast.error(
        t('flow.missingCanvasForDebug', 'Missing canvas ID. Unable to debug.'),
      )
      return
    }

    setRun(undefined)
    if (!(await inputs.readyToRun(nextValues))) return
    let response: unknown
    try {
      response = await debugSingle({
        canvas_id: canvasId,
        component_id: componentId,
        inputs: transferInputsArrayToObject(nextValues),
      })
    } catch {
      setRun({ componentId, failed: true })
      return
    }
    const responseMeta =
      response && typeof response === 'object'
        ? (response as DebugResponseLike)
        : {}

    setRun({ componentId, response })

    const ok =
      responseMeta.retcode === 0 ||
      responseMeta.code === 0 ||
      responseMeta.ok === true
    const codeExecError = getCodeExecPayloadError(response)

    if (codeExecError) {
      toast.error(codeExecError)
    } else if (ok) {
      toast.success(
        t('flow.singleStepDebugStarted', 'Single-node debug started'),
      )
    } else if (responseMeta.retmsg || responseMeta.message) {
      toast.error(
        responseMeta.retmsg ||
          responseMeta.message ||
          t('flow.singleStepDebugFailed', 'Single-node debug failed'),
      )
    }
  }

  const serializedResult = useMemo(() => {
    if (!result) {
      return ''
    }

    try {
      return JSON.stringify(result, null, 2)
    } catch {
      return String(result)
    }
  }, [result])

  return (
    <Sheet
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          onClose()
        }
      }}
      modal={false}
    >
      <SheetContent
        showOverlay={false}
        showCloseButton={false}
        className="top-(--editor-top) h-auto p-0 sm:max-w-[560px]"
      >
        <SheetTitle className="sr-only">
          {t('flow.testRun', 'Test run')}
        </SheetTitle>
        <SheetDescription className="sr-only">
          {t(
            'flow.singleStepDebugDescription',
            'Configure debug inputs for the current node and inspect the single-step result.',
          )}
        </SheetDescription>

        <SheetHeader className="border-b border-line px-space-md py-space-sm">
          <div className="flex items-center justify-between">
            <span className="text-base font-medium text-fg">
              {t('flow.testRun', 'Test run')}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="text-fg-muted transition-colors hover:text-fg"
              aria-label={t('common.close')}
              onClick={onClose}
            >
              <X className="size-4" />
            </Button>
          </div>
        </SheetHeader>

        <section className="overflow-y-auto px-space-md py-space-sm">
          {inputs.failed ? (
            <div
              role="alert"
              className="flex items-center justify-between gap-space-sm text-sm text-danger-fg"
            >
              {inputs.failed === 'save'
                ? t('flow.saveBeforeDebugFailed')
                : t('flow.debugInputLoadFailed')}
              <Button variant="outline" onClick={inputs.retry}>
                {t('common.retry')}
              </Button>
            </div>
          ) : inputs.loading ? (
            <output className="text-sm text-fg-muted">
              {t('flow.loading')}
            </output>
          ) : (
            <DebugContent
              canvasId={canvasId}
              parameters={inputs.parameters}
              prefillValues={inputs.prefilled}
              ok={handleRunDebug}
              isNext={false}
              loading={inputs.checking || isLoading}
              className="min-h-0 flex-1 overflow-auto pb-space-md"
              maxHeight="max-h-screen"
            />
          )}

          {(inputs.held || shown?.failed) && (
            <p role="alert" className="mt-space-sm text-sm text-danger-fg">
              {inputs.held === 'unsaved'
                ? t('flow.notSavedBeforeRun')
                : inputs.held === 'changed'
                  ? t('flow.inputsChangedBeforeRun')
                  : t('flow.singleStepDebugFailed')}
            </p>
          )}
          {result ? (
            shouldUseCodeExecLayout ? (
              <CodeExecDebugInspector
                result={result}
                componentId={componentId}
              />
            ) : (
              <div className="mt-space-md rounded-radius-md border border-line bg-sunken">
                <div className="border-b border-line px-space-sm py-space-xs text-sm text-fg-muted">
                  {t('agent.runtimePanel.formSheet.jsonLabel')}
                </div>
                <pre className="max-h-screen overflow-auto p-space-sm text-xs text-fg">
                  {serializedResult}
                </pre>
              </div>
            )
          ) : null}
        </section>
      </SheetContent>
    </Sheet>
  )
}

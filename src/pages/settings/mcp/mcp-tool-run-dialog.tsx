import { useId, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ArrowRight,
  CircleAlert,
  CircleCheck,
  Clock3,
  LoaderCircle,
  LockKeyhole,
  Play,
  ShieldQuestion,
  Wrench,
  X,
} from 'lucide-react'
import { mcpAPI } from '@/api/mcp'
import { Button } from '@/components/ui/button'
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from '@/components/ui/item'
import { Label } from '@/components/ui/label'
import {
  ModalClose,
  ModalContent,
  ModalDescription,
  ModalRoot,
  ModalTitle,
} from '@/components/ui/modal-primitives'
import { Textarea } from '@/components/ui/textarea'
import {
  Trace,
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from '@/components/ui/trace'
import type { MCPTool } from '@/types/mcp'
import {
  safeToolJson,
  toolPreview,
  toolReceipt,
  type ToolReceipt,
} from './mcp-tool-confirmation'
import { parseToolArguments } from './mcp-utils'

export interface ToolRunTarget {
  tool: MCPTool
  serverId: string
  serverName: string
  /** Pointer activation does not focus the opener in every browser. */
  returnFocus?: HTMLButtonElement
}

type Preview = ReturnType<typeof toolPreview>
type Step =
  | { phase: 'edit'; invalid?: boolean }
  | { phase: 'review'; args: Record<string, unknown>; preview: Preview }
  | { phase: 'running'; preview: Preview }
  | {
      phase: 'result'
      preview: Preview
      receipt: ToolReceipt
      duration: number
    }

export function MCPToolRunDialog({
  target,
  onClose,
}: {
  target: ToolRunTarget | null
  onClose: () => void
}) {
  // A closed or replaced target retires its approval, draft and pending result.
  if (!target) return null
  return (
    <ToolSession
      key={JSON.stringify([
        target.serverId,
        target.serverName,
        target.tool.name,
      ])}
      target={target}
      onClose={onClose}
    />
  )
}

function ToolSession({
  target,
  onClose,
}: {
  target: ToolRunTarget
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState('')
  const [step, setStep] = useState<Step>({ phase: 'edit' })
  const editor = useRef<HTMLTextAreaElement>(null)
  const editButton = useRef<HTMLButtonElement>(null)
  const status = useRef<HTMLDivElement>(null)
  const consumed = useRef(false)
  const argsId = useId()
  const warningId = useId()
  const { tool, serverName, serverId } = target

  useLayoutEffect(() => {
    if (step.phase === 'review')
      editButton.current?.focus({ preventScroll: true })
    else if (step.phase !== 'edit') status.current?.focus()
  }, [step.phase])

  const edit = () => {
    setStep({ phase: 'edit' })
    requestAnimationFrame(() => editor.current?.focus())
  }
  const review = () => {
    const args = parseToolArguments(draft)
    if (!args) {
      setStep({ phase: 'edit', invalid: true })
      editor.current?.focus()
      return
    }
    consumed.current = false
    setStep({
      phase: 'review',
      args,
      preview: toolPreview(args, tool.inputSchema),
    })
  }

  const approve = async () => {
    if (step.phase !== 'review' || consumed.current) return
    consumed.current = true
    const { args, preview } = step
    setStep({ phase: 'running', preview })
    const started = performance.now()
    let receipt: ToolReceipt
    try {
      const response = await mcpAPI.testTool({
        mcp_id: serverId,
        tool_name: tool.name,
        arguments: args,
        timeout: 30,
      })
      receipt = toolReceipt(response, preview.masked)
    } catch {
      // A lost response does not imply the service rolled the action back.
      receipt = { status: 'unconfirmed' }
    }
    setStep({
      phase: 'result',
      preview,
      receipt,
      duration: Math.round(performance.now() - started),
    })
  }

  return (
    <ModalRoot
      open
      disablePointerDismissal={step.phase !== 'edit'}
      onOpenChange={(open, details) => {
        if (open) return
        if (step.phase === 'review' && details.reason === 'escape-key') {
          details.cancel()
          edit()
        } else onClose()
      }}
    >
      <ModalContent
        className="flex max-w-xl flex-col overflow-x-hidden"
        returnFocus={target.returnFocus}
        initialFocus={(interaction) =>
          interaction === 'touch' ? true : editor.current
        }
      >
        <header className="flex max-h-[30dvh] shrink-0 items-start gap-space-md overflow-y-auto p-space-base sm:px-space-lg sm:pt-[min(3dvh,var(--space-lg))]">
          <span className="hidden size-9 shrink-0 items-center justify-center rounded-radius-lg bg-sunken text-fg-muted min-[360px]:flex">
            <Wrench className="size-icon-md" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <ModalTitle className="font-mono text-base font-semibold wrap-anywhere">
              {tool.name}
            </ModalTitle>
            <ModalDescription className="text-sm wrap-anywhere text-fg-muted">
              {t('mcp.tools.runOn', { server: serverName })}
            </ModalDescription>
          </div>
          <ModalClose
            render={
              <Button
                type="button"
                variant="ghost"
                size={step.phase === 'review' ? 'sm' : 'icon-sm'}
              />
            }
            aria-label={t(
              step.phase === 'review' ? 'common.cancel' : 'common.close',
            )}
          >
            {step.phase === 'review' ? t('common.cancel') : <X aria-hidden />}
          </ModalClose>
        </header>
        <section
          key={step.phase}
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Keyboard users must be able to scroll every argument before approving.
          tabIndex={step.phase === 'edit' ? undefined : 0}
          aria-label={t('mcp.tools.arguments')}
          className="min-h-24 space-y-space-base overflow-y-auto overscroll-contain px-space-base pb-space-base focus-ring sm:px-space-lg sm:pb-[min(3dvh,var(--space-lg))]"
        >
          {(step.phase === 'edit' || step.phase === 'review') &&
            tool.description && (
              <p className="text-sm wrap-anywhere whitespace-pre-wrap text-fg-muted">
                {tool.description}
              </p>
            )}
          {step.phase === 'edit' ? (
            <>
              {tool.inputSchema && (
                <details className="text-sm">
                  <summary className="cursor-pointer rounded-radius-sm text-fg-muted focus-ring">
                    {t('mcp.tools.schema')}
                  </summary>
                  <pre className="mt-space-xs rounded-radius-md bg-sunken p-space-sm font-mono text-xs wrap-anywhere whitespace-pre-wrap text-fg-muted">
                    {safeToolJson(tool.inputSchema)}
                  </pre>
                </details>
              )}
              <div className="flex flex-col gap-space-xs">
                <Label htmlFor={argsId}>{t('mcp.tools.arguments')}</Label>
                <Textarea
                  ref={editor}
                  id={argsId}
                  value={draft}
                  rows={5}
                  className="font-mono text-sm"
                  spellCheck={false}
                  autoComplete="off"
                  placeholder={t(
                    tool.inputSchema
                      ? 'mcp.tools.argumentsPlaceholder'
                      : 'mcp.tools.noArguments',
                  )}
                  aria-invalid={step.invalid}
                  aria-describedby={
                    step.invalid ? `${argsId}-error` : undefined
                  }
                  onChange={(event) => {
                    setDraft(event.target.value)
                    if (step.invalid) setStep({ phase: 'edit' })
                  }}
                />
                {step.invalid && (
                  <p
                    id={`${argsId}-error`}
                    role="alert"
                    className="text-xs text-danger-fg"
                  >
                    {t('mcp.tools.invalidArguments')}
                  </p>
                )}
              </div>
            </>
          ) : (
            <>
              {step.phase !== 'review' && (
                <div tabIndex={-1} ref={status} className="outline-hidden">
                  <RunStatus step={step} />
                </div>
              )}
              <ArgumentPreview preview={step.preview} />
            </>
          )}
        </section>
        {/* shadcn/ui Confirmation: the decision is an Item outside the run Trace. */}
        {step.phase === 'review' ? (
          <div className="shrink-0 px-space-base pb-space-base sm:px-space-lg sm:pb-[min(3dvh,var(--space-lg))]">
            <Item
              variant="outline"
              size="sm"
              className="bg-sunken p-space-base"
            >
              <ItemMedia variant="icon" className="text-warning-fg">
                <ShieldQuestion aria-hidden />
              </ItemMedia>
              <ItemContent id={warningId}>
                <ItemTitle>{t('mcp.tools.confirm')}</ItemTitle>
                <ItemDescription>{t('mcp.tools.effect')}</ItemDescription>
              </ItemContent>
              <ItemActions className="basis-full flex-wrap sm:ps-6 max-[360px]:[&>button]:grow">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  ref={editButton}
                  aria-describedby={warningId}
                  onClick={edit}
                >
                  {t('mcp.tools.edit')}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  aria-describedby={warningId}
                  onClick={(event) => {
                    // A second click on Review can land here after layout changes.
                    if (event.detail <= 1) void approve()
                  }}
                  leftIcon={<Play aria-hidden />}
                >
                  {t('mcp.tools.allowOnce')}
                </Button>
              </ItemActions>
            </Item>
          </div>
        ) : (
          <footer className="flex shrink-0 flex-wrap items-center justify-end gap-space-sm border-t border-line px-space-base py-space-base sm:px-space-lg">
            {step.phase === 'edit' ? (
              <>
                <ModalClose render={<Button type="button" variant="outline" />}>
                  {t('common.cancel')}
                </ModalClose>
                <Button
                  type="button"
                  onClick={review}
                  rightIcon={<ArrowRight aria-hidden />}
                >
                  {t('mcp.tools.review')}
                </Button>
              </>
            ) : (
              <>
                {step.phase === 'result' && (
                  <Button type="button" variant="outline" onClick={edit}>
                    {t('mcp.tools.edit')}
                  </Button>
                )}
                <ModalClose render={<Button type="button" />}>
                  {t('common.close')}
                </ModalClose>
              </>
            )}
          </footer>
        )}
      </ModalContent>
    </ModalRoot>
  )
}

function ArgumentPreview({ preview }: { preview: Preview }) {
  const { t } = useTranslation()
  return (
    <section className="space-y-space-sm">
      <h3 className="text-sm font-medium">
        {t('mcp.tools.parameterCount', { count: preview.rows.length })}
      </h3>
      {preview.rows.length > 0 && (
        <dl className="divide-y divide-line-subtle rounded-radius-lg border border-line text-sm">
          {preview.rows.map(({ name, text }) => (
            <div
              key={name}
              className="grid gap-space-xs px-space-base py-[min(1dvh,var(--space-sm))] wrap-anywhere sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] sm:gap-space-md"
            >
              <dt className="font-mono text-xs leading-5 text-fg-muted">
                {name}
              </dt>
              <dd className="whitespace-pre-wrap">{text}</dd>
            </div>
          ))}
        </dl>
      )}
      {preview.masked && (
        <p className="flex items-start gap-space-xs text-xs leading-5 text-fg-muted">
          <LockKeyhole aria-hidden className="mt-0.5 size-icon-xs shrink-0" />
          {t('mcp.tools.masked')}
        </p>
      )}
    </section>
  )
}

const runFeedback = {
  running: {
    icon: LoaderCircle,
    tone: 'animate-spin motion-reduce:animate-none',
    label: 'mcp.tools.running',
    state: 'running',
  },
  success: {
    icon: CircleCheck,
    tone: 'text-success-fg',
    label: 'mcp.tools.runSucceeded',
    state: undefined,
  },
  failed: {
    icon: CircleAlert,
    tone: 'text-danger-fg',
    label: 'mcp.tools.runFailed',
    state: 'error',
  },
  unconfirmed: {
    icon: Clock3,
    tone: 'text-warning-fg',
    label: 'mcp.tools.unconfirmed',
    state: undefined,
  },
} as const

function RunStatus({
  step,
}: {
  step: Extract<Step, { phase: 'running' | 'result' }>
}) {
  const { t } = useTranslation()
  const status = step.phase === 'running' ? 'running' : step.receipt.status
  const { icon: Icon, tone, label, state } = runFeedback[status]
  return (
    <Trace>
      <output>
        <TraceLine className="flex-wrap" status={state}>
          <TraceIcon>
            <Icon className={tone} />
          </TraceIcon>
          <TraceTitle className="whitespace-normal">{t(label)}</TraceTitle>
          {step.phase === 'result' && (
            <TraceDescription>
              {t('mcp.common.milliseconds', { value: step.duration })}
            </TraceDescription>
          )}
        </TraceLine>
      </output>
      {status !== 'success' && (
        <p className="text-sm text-fg-muted">
          {t(
            status === 'running'
              ? 'mcp.tools.inFlight'
              : 'mcp.tools.beforeRetry',
          )}
        </p>
      )}
      {step.phase === 'result' && step.receipt.output && (
        <pre className="rounded-radius-md bg-sunken p-space-sm font-mono text-xs wrap-anywhere whitespace-pre-wrap">
          {step.receipt.output}
        </pre>
      )}
    </Trace>
  )
}

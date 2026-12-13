/**
 * Adapted from shadcn/ui Terminal's CommandRow (MIT), Copyright (c) 2023 shadcn.
 * https://ui.shadcn.com/docs/ai-elements/base/terminal
 * The admin probe returns one receipt, with separate stdout and stderr.
 */
import { useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import {
  CircleAlert,
  CircleCheck,
  Copy,
  LoaderCircle,
  TerminalIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockHeader,
  CodeBlockTitle,
} from '@/components/ui/code-block'
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from '@/components/ui/trace'
import { getCurrentLanguage } from '@/locales/i18n'
import { cn, copyToClipboard } from '@/lib/utils'
import { toast } from '@/lib/toast'
import type { SandboxReceipt } from './sandbox-receipt'

function duration(seconds: number) {
  const millis = seconds < 1
  return new Intl.NumberFormat(getCurrentLanguage(), {
    style: 'unit',
    unit: millis ? 'millisecond' : 'second',
    maximumFractionDigits: 2,
  }).format(millis ? seconds * 1000 : seconds)
}

function TerminalStream({
  output,
  stream,
  failed,
}: {
  output: string
  stream: 'stdout' | 'stderr'
  failed: boolean
}) {
  const { t } = useTranslation()
  const label = t(`sandbox.terminal.${stream}`)
  async function copy() {
    try {
      await copyToClipboard(output)
      toast.success(t('common.copied'))
    } catch {
      toast.error(t('common.copyFailed'))
    }
  }
  return (
    <CodeBlock
      size="sm"
      variant={failed && stream === 'stderr' ? 'destructive' : 'default'}
    >
      <CodeBlockHeader className="border-b border-line-subtle bg-surface px-space-md py-space-xs">
        <CodeBlockTitle className="text-xs">{label}</CodeBlockTitle>
        <CodeBlockActions>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            aria-label={t('sandbox.terminal.copy', { stream: label })}
            leftIcon={<Copy aria-hidden />}
            onClick={() => void copy()}
          >
            <span className="hidden sm:inline">{t('common.copy')}</span>
          </Button>
        </CodeBlockActions>
      </CodeBlockHeader>
      <CodeBlockContent
        aria-label={label}
        className="max-h-64 overscroll-contain px-space-md py-space-sm leading-relaxed wrap-anywhere whitespace-pre-wrap"
      >
        {output}
      </CodeBlockContent>
    </CodeBlock>
  )
}

export function SandboxTerminal({
  receipt,
  trigger,
}: {
  /** No receipt while the single HTTP request is in flight. */
  receipt?: SandboxReceipt
  trigger: RefObject<HTMLButtonElement | null>
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(true)
  const panel = useRef<HTMLElement>(null)
  const running = !receipt
  const failed = receipt?.status === 'failed'
  const unknown = receipt?.status === 'unverified'
  const result = receipt && !unknown ? receipt : null
  const title = t(
    running
      ? 'sandbox.testing'
      : unknown
        ? 'sandbox.terminal.unverified'
        : failed
          ? 'sandbox.testFailed'
          : 'sandbox.testPassed',
  )
  const hint = unknown
    ? t(`sandbox.terminal.${receipt.reason}`)
    : result?.missingMarker
      ? t('sandbox.terminal.missingMarker')
      : null

  // Keep the check beside its trigger without dragging a reader back after
  // they have moved away, or jumping to the bottom of a long log.
  useLayoutEffect(() => {
    const surface = panel.current
    const button = trigger.current
    const body = surface?.closest('[data-scroll-root="settings-body"]')
    if (!surface || !button || !body) return
    const bounds = body.getBoundingClientRect()
    const anchor = button.getBoundingClientRect()
    if (anchor.top < bounds.top || anchor.bottom > bounds.bottom) return
    const rect = surface.getBoundingClientRect()
    const visibleEnd = rect.top + Math.min(rect.height, bounds.height * 0.6)
    if (visibleEnd > bounds.bottom)
      body.scrollTop += visibleEnd - bounds.bottom + 12
  }, [running, trigger])

  const heading = (
    <TraceLine
      status={running ? 'running' : failed ? 'error' : undefined}
      className={cn(
        'w-full flex-wrap text-fg',
        failed && 'text-danger-fg',
        unknown && 'text-warning-fg',
      )}
    >
      <TraceIcon>
        {running ? (
          <LoaderCircle className="animate-spin motion-reduce:animate-none" />
        ) : failed || unknown ? (
          <CircleAlert />
        ) : (
          <CircleCheck className="text-success-fg" />
        )}
      </TraceIcon>
      <TraceTitle className="font-medium whitespace-normal">{title}</TraceTitle>
      {result && (
        <TraceDescription className="min-w-0 shrink text-xs wrap-anywhere text-fg-muted">
          {t('sandbox.terminal.exitCode', { code: result.exitCode })} ·{' '}
          {duration(result.seconds)}
        </TraceDescription>
      )}
    </TraceLine>
  )
  const hasOutput = Boolean(result?.stdout || result?.stderr)
  const streams = failed
    ? (['stderr', 'stdout'] as const)
    : (['stdout', 'stderr'] as const)

  return (
    <section
      ref={panel}
      aria-label={t('sandbox.terminal.title')}
      className="min-w-0 space-y-space-sm rounded-radius-lg border border-line bg-surface p-space-md"
    >
      <div className="flex items-center gap-space-sm text-xs font-medium text-fg-muted">
        <TerminalIcon className="size-icon-sm" aria-hidden />
        {t('sandbox.terminal.title')}
      </div>
      <output className="sr-only">
        {title} {hint}
      </output>
      <Trace>
        {result && hasOutput ? (
          <TraceCollapsible open={open} onOpenChange={setOpen}>
            <TraceCollapsibleTrigger
              type="button"
              className="w-full justify-between py-space-xs"
            >
              {heading}
            </TraceCollapsibleTrigger>
            <TraceCollapsibleContent className="space-y-space-sm">
              {streams.map(
                (stream) =>
                  result[stream] && (
                    <TerminalStream
                      key={stream}
                      stream={stream}
                      output={result[stream]}
                      failed={failed}
                    />
                  ),
              )}
            </TraceCollapsibleContent>
          </TraceCollapsible>
        ) : (
          heading
        )}
      </Trace>
      {hint && <p className="text-sm leading-relaxed text-fg-muted">{hint}</p>}
      {result?.withheld && (
        <p className="text-xs leading-relaxed text-fg-muted">
          {t('sandbox.terminal.withheld')}
        </p>
      )}
      {result && !hasOutput && !result.withheld && (
        <p className="text-sm text-fg-muted">{t('sandbox.terminal.empty')}</p>
      )}
    </section>
  )
}

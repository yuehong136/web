/**
 * StackTrace from shadcn/ui's Base Stack Trace example (MIT), adapted for
 * Agent records. A frame has no external editor or source URL to open.
 * https://ui.shadcn.com/docs/ai-elements/base/stack-trace
 */
import { FileCodeIcon, LayersIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from '@/components/ui/trace'
import type { TraceFrame } from '@/pages/agent/adapters/trace-diagnostics'

function Frame({ frame }: { frame: TraceFrame }) {
  return (
    <TraceLine className="w-full flex-wrap gap-x-space-sm gap-y-0 text-xs">
      <TraceIcon>
        <FileCodeIcon />
      </TraceIcon>
      {frame.name && (
        <TraceTitle className="font-mono text-xs wrap-anywhere whitespace-normal text-fg">
          {frame.name}
        </TraceTitle>
      )}
      <span className="ms-auto font-mono text-xs wrap-anywhere text-fg-muted">
        {frame.file}:{frame.lineNumber}
        {frame.column && `:${frame.column}`}
      </span>
    </TraceLine>
  )
}

export function StackTrace({
  frames,
  truncated,
}: {
  frames: TraceFrame[]
  truncated: boolean
}) {
  const { t } = useTranslation()
  const appFrames = frames.filter((frame) => !frame.internal)
  const internalFrames = frames.filter((frame) => frame.internal)
  if (!frames.length) return null
  return (
    <Trace
      data-trace-frames
      className="gap-space-xs rounded-radius-md border border-line-subtle bg-surface px-space-sm py-space-xs"
    >
      <ol className="max-h-44 overflow-auto">
        {appFrames.map((frame, index) => (
          <li key={index} className="flex min-h-7 items-center">
            <Frame frame={frame} />
          </li>
        ))}
      </ol>
      {internalFrames.length > 0 && (
        <TraceCollapsible>
          <TraceCollapsibleTrigger
            className="min-h-8 w-full justify-between"
            data-trace-internal=""
          >
            <TraceLine>
              <TraceIcon>
                <LayersIcon />
              </TraceIcon>
              <TraceTitle className="text-xs">
                {t('agent.traceWorkbench.diagnostic.internal', {
                  count: internalFrames.length,
                })}
              </TraceTitle>
            </TraceLine>
          </TraceCollapsibleTrigger>
          <TraceCollapsibleContent className="ms-0 mt-0 border-0 ps-0">
            <ol className="flex max-h-44 flex-col gap-space-sm overflow-auto rounded-radius-md bg-sunken p-space-sm font-mono text-xs">
              {internalFrames.map((frame, index) => (
                <li key={index}>
                  <Frame frame={frame} />
                </li>
              ))}
            </ol>
          </TraceCollapsibleContent>
        </TraceCollapsible>
      )}
      {truncated && (
        <span className="text-xs">
          {t('agent.traceWorkbench.diagnostic.truncated')}
        </span>
      )}
    </Trace>
  )
}

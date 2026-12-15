import { memo, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import {
  DocumentImage,
  DocumentImagePreviewProvider,
} from '@/components/knowledge/document-image'
import { getRuntimeImageFileId } from '@/lib/agent/runtime-image-url'
import type { INodeEvent } from '../../hooks/use-node-loading'
import {
  isImageToolCall,
  isRefusedToolCall,
  runtimeToolCallLabel,
  useElapsedSeconds,
} from '../../features/runtime-workbench/components/runtime-tool-call-rows'
import {
  buildRuntimeToolCalls,
  type RuntimeToolCall,
} from '../../features/runtime-workbench/runtime-tool-calls'

// The current image models answer in seconds at low quality and in a minute
// or two at high quality. The hint is for a wait that has outlasted the first.
const WAIT_HINT_AFTER_SECONDS = 20
// What the image models make when nothing fixes the size.
const DEFAULT_SIDE = 1024

interface RuntimeToolOutputsProps {
  events?: INodeEvent[]
  /** The answer is still being written. */
  loading: boolean
  /** The answer's text: an image it already shows is not shown twice. */
  content: string
}

/**
 * What an image tool call gives the reader outside the answer's own text: a
 * place held in the shape of the image while it is made, the image as soon as
 * the call ends, and one plain line when the provider refuses or fails. It
 * sits under the text, where the Agent appends the image link once the answer
 * is complete, so the image stays where it first appeared.
 */
export const RuntimeToolOutputs = memo(function RuntimeToolOutputs({
  events,
  loading,
  content,
}: RuntimeToolOutputsProps) {
  const calls = useMemo(
    () => buildRuntimeToolCalls(events, loading).filter(isImageToolCall),
    [events, loading],
  )
  if (!calls.length) return null
  return (
    <>
      {calls.map((call) => (
        <ImageCallOutput key={call.callId} call={call} content={content} />
      ))}
    </>
  )
})

function ImageCallOutput({
  call,
  content,
}: {
  call: RuntimeToolCall
  content: string
}) {
  const { t } = useTranslation()
  if (call.status === 'running') return <ImagePlaceholders call={call} />
  if (call.status === 'failed')
    return (
      <output
        className="block text-xs break-words text-warning-fg"
        data-tool-output="failed"
      >
        {t(
          isRefusedToolCall(call)
            ? 'agent.runtimePanel.toolCall.imageRefusedHint'
            : 'agent.runtimePanel.toolCall.imageFailedHint',
        )}
      </output>
    )
  const images = call.files.filter(
    (file) =>
      file.mimeType?.startsWith('image/') && !content.includes(file.url),
  )
  if (!images.length) return null
  return (
    <div className="space-y-space-sm" data-tool-output="images">
      {images.map((file) => {
        const fileId = getRuntimeImageFileId(file.url)
        // An image link that is not a runtime file of this API is left to the
        // answer, which knows how to read it.
        return fileId ? (
          <DocumentImagePreviewProvider key={file.url} resetKey={fileId}>
            <DocumentImage
              source={{ kind: 'runtime', fileId }}
              alt={file.name}
              preview
              className="max-w-full"
            />
          </DocumentImagePreviewProvider>
        ) : null
      })}
    </div>
  )
}

function ImagePlaceholders({ call }: { call: RuntimeToolCall }) {
  const { t } = useTranslation()
  const seconds = useElapsedSeconds(call.startedAt, true)
  const { count = 1, width, height } = call.expectedOutput ?? {}
  const tile = {
    maxWidth: width ?? DEFAULT_SIDE,
    aspectRatio: `${width ?? DEFAULT_SIDE} / ${height ?? DEFAULT_SIDE}`,
  }
  return (
    <div className="space-y-space-sm" data-tool-output="pending">
      <span className="sr-only">{runtimeToolCallLabel(call, t)}</span>
      {/* One under another, as the finished images are laid out in the answer. */}
      {Array.from({ length: count }, (_, index) => (
        <div
          key={index}
          aria-hidden="true"
          data-image-placeholder
          className="w-full skeleton-shimmer rounded-radius-md motion-reduce:animate-none"
          style={tile}
        />
      ))}
      {/* The steps above name the call and count its seconds; this adds only
          what a long wait needs said. */}
      {seconds !== undefined && seconds >= WAIT_HINT_AFTER_SECONDS && (
        <output className="block text-xs text-fg-muted">
          {t('agent.runtimePanel.toolCall.imageWaitHint')}
        </output>
      )}
    </div>
  )
}

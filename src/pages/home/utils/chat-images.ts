import { createContext } from 'react'
import type { ImageBatch, ImageRequest } from '@/api/image-generations'
import type { ChatMessage } from '@/pages/home/types'

export interface ImageDraft {
  reference?: string
}
export const OpenImageComposer = createContext<
  ((draft: ImageDraft) => void) | null
>(null)
export type ImageTarget = Pick<ImageRequest, 'chat_id' | 'session_id'>
export type SendImage = (
  prompt: string,
  generate: (
    target: ImageTarget,
    signal: AbortSignal,
  ) => Promise<ImageBatch | undefined>,
) => Promise<void> | false

export function appendImageTurn(
  previous: ChatMessage[],
  result: ImageBatch,
): ChatMessage[] {
  const id = result.request_id
  if (
    result.state !== 'succeeded' ||
    previous.some((message) => message.id === id)
  )
    return previous
  const timestamp = new Date().toLocaleTimeString()
  return [
    ...previous,
    { role: 'user', content: result.prompt, id, timestamp },
    {
      role: 'assistant',
      id: `image-${id}`,
      timestamp,
      content: result.images
        .map((file) => `![${file.name}](${file.url})`)
        .join('\n\n'),
      generatedImages: result.images.map((file) => file.id),
      completionConfirmed: true,
    },
  ]
}

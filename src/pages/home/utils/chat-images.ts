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

// Only the product's own image turns consist entirely of generated files.
// Retain ordinary markdown (including captions) on every other response.
export function historyImages(message: {
  content?: string
  role?: string
  generated_files?: unknown
}) {
  const files: unknown = message.generated_files
  if (message.role !== 'assistant' || !Array.isArray(files) || !files.length)
    return
  const ids: string[] = []
  const links: string[] = []
  for (const file of files) {
    if (
      typeof file?.id !== 'string' ||
      !/^[a-f0-9]{32}$/.test(file.id) ||
      typeof file.name !== 'string' ||
      file.url !== `/api/v1/documents/runtime/${file.id}/image`
    )
      return
    ids.push(file.id)
    links.push(`![${file.name}](${file.url})`)
  }
  if (links.join('\n\n') === message.content) return ids
  return undefined
}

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

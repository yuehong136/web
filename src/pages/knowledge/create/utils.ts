import type { TFunction } from 'i18next'
import { APIError } from '@/api/client'
import { KNOWLEDGE_NAME_MAX_BYTES } from '@/lib/knowledge/name'

export { validateKnowledgeName } from '@/lib/knowledge/name'

/** Whether the service refused the name because another base has it. */
export const isNameTaken = (error: unknown) =>
  // 102 also stands for other refusals, and other codes can quote a name.
  error instanceof APIError &&
  error.code === '102' &&
  /^Dataset name '.+' already exists$/.test(error.message)

/** Fixed wording only: a remote message may hold anything. */
export const getCreateKnowledgeErrorMessage = (
  error: unknown,
  t: TFunction,
): string =>
  t(`knowledge.create.errors.${isNameTaken(error) ? 'nameExists' : 'generic'}`)

/** A file's name without its ending, as long as a knowledge base takes. */
export function nameFromFile(fileName: string): string {
  const name = fileName.replace(/\.[^.]+$/, '').trim()
  const { read } = new TextEncoder().encodeInto(
    name,
    new Uint8Array(KNOWLEDGE_NAME_MAX_BYTES),
  )
  return name.slice(0, read).trimEnd()
}

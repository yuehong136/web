import type { TFunction } from 'i18next'
import { APIError } from '@/api/client'

export { validateKnowledgeName } from '@/lib/knowledge/name'

export function getCreateKnowledgeErrorMessage(error: unknown, t: TFunction) {
  // 102 also covers unrelated validation failures. Never echo server text.
  const duplicate =
    error instanceof APIError &&
    error.code === '102' &&
    /^Dataset name '.+' already exists$/.test(error.message)
  return {
    duplicate,
    message: duplicate
      ? t('knowledge.create.errors.nameExists')
      : t('knowledge.create.errors.generic'),
  }
}

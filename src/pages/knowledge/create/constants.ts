import { getProductLanguage, type ProductLocale } from '@/locales/i18n'
import type { CreateKnowledgeFormValues } from './types'

export const LANGUAGE_OPTIONS = [
  'Chinese',
  'English',
  'Japanese',
  'Korean',
  'Dutch',
] as const
const PRODUCT_LANGUAGES = {
  'zh-CN': 'Chinese',
  'en-US': 'English',
  'ko-KR': 'Korean',
} satisfies Record<ProductLocale, (typeof LANGUAGE_OPTIONS)[number]>

/** An empty form. Documents are most likely in the language of the reader. */
export const emptyForm = (): CreateKnowledgeFormValues => ({
  name: '',
  description: '',
  language: PRODUCT_LANGUAGES[getProductLanguage()],
  permission: 'me',
  parseType: 1,
  parser_id: '',
  pipeline_id: '',
  embd_id: '',
})
export const PERMISSION_OPTIONS = ['me', 'team'] as const

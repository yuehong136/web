import { resource as english } from '../en-US/preview-errors'
import { withEnglishFallback } from './fallback'

export const resource = withEnglishFallback(english, {
  'previewErrors.view.unreadable':
    '파일을 읽을 수 없습니다. 손상되었거나 지원되지 않는 형식일 수 있습니다.',
})

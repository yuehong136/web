import english from '../en-US/runs'
import { withEnglishFallback } from './fallback'

export const resource = withEnglishFallback(english, {})

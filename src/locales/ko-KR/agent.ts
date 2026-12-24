import english from '../en-US/agent'
import { withEnglishFallback } from './fallback'
import { translations as part0 } from './agent-1'
import { translations as part1 } from './agent-2'

export const resource = withEnglishFallback(english, { ...part0, ...part1 })

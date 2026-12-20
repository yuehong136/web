import english from '../en-US/layout'
import { withEnglishFallback } from './fallback'
import { translations as part0 } from './layout-1'

export const resource = withEnglishFallback(english, {
  ...part0,
  'layout.nav.creative': '크리에이티브 스튜디오',
  'layout.pageTitles.creative': '카이르보 스튜디오',
  'layout.pageTitles.knowledgeCompilation': '지식 컴파일',
})

import english from '../en-US/knowledge'
import { withEnglishFallback } from './fallback'
import { translations as part0 } from './knowledge-1'
import { translations as part1 } from './knowledge-2'

export const resource = withEnglishFallback(english, {
  ...part0,
  ...part1,
  'knowledge.documents.generate.tasksTitle': '생성 작업',
  'knowledge.documents.generate.viewLogs': '로그 보기',
  'knowledge.documents.generate.deleteResult': '생성 결과 삭제',
  'knowledge.documents.generate.pause': '작업 중지',
  'knowledge.documents.generate.collapse': '접기',
  'knowledge.documents.generate.expandLogs': '로그 펼치기',
  'knowledge.documents.generate.status.running': '생성 중',
  'knowledge.documents.generate.action.start': '생성 시작',
  'knowledge.documents.generate.action.failed': '다시 시도',
})

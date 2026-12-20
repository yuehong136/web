import english from '../en-US/creative'
import { withEnglishFallback } from './fallback'
export const resource = withEnglishFallback(english, {
  'creative.projects': '내 프로젝트',
  'creative.recent': '최근 프로젝트',
  'creative.board': '캔버스',
  'creative.story': '스토리보드',
  'creative.cut': '편집',
  'creative.newProject': '새 프로젝트',
  'creative.create': '만들기',
  'creative.cancel': '취소',
  'creative.close': '닫기',
  'creative.open': '열기',
  'creative.retry': '재시도',
  'creative.save': '버전 저장',
  'creative.export': '내보내기',
  'creative.history': '버전',
  'creative.agent': '플래너',
  'creative.files': '미디어',
  'creative.properties': '속성',
  'creative.layers': '레이어',
  'creative.import': '미디어 가져오기',
  'creative.start': '새 작업 시작',
})

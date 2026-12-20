import english from '../en-US/knowledge'
import { withEnglishFallback } from './fallback'
import { translations as part0 } from './knowledge-1'
import { translations as part1 } from './knowledge-2'

export const resource = withEnglishFallback(english, {
  'knowledge.nav.compilation': '지식 컴파일',
  'knowledge.compilation.query': '의미로 컴파일 결과 검색',
  'knowledge.compilation.similarity': '벡터 유사도',
  'knowledge.compilation.sourceDocument': '원본 문서 열기',
  'knowledge.compilation.noMatches': '일치하는 컴파일 결과가 없습니다.',
  'knowledge.compilation.subtitle':
    '문서의 정리 방식을 선택한 후 지식 베이스에서 위키나 스킬 라이브러리를 만듭니다.',
  'knowledge.compilation.source': '문서 템플릿',
  'knowledge.compilation.group': '템플릿 그룹',
  'knowledge.compilation.newGroup': '템플릿 그룹 만들기',
  'knowledge.compilation.groupName': '그룹 이름',
  'knowledge.compilation.choose': '문서 선택',
  'knowledge.compilation.file': '문서 구조',
  'knowledge.compilation.dataset': '위키 출처',
  'knowledge.compilation.templates': '템플릿을 하나 이상 선택하세요',
  'knowledge.compilation.createFirst':
    '이 문서를 정리할 템플릿 그룹을 만드세요.',
  'knowledge.compilation.rules': '모델 지침',
  'knowledge.compilation.groupNote':
    '문서 템플릿은 조합할 수 있습니다. 위키는 별도 그룹을 사용하세요.',
  'knowledge.compilation.manage': '템플릿 관리',
  'knowledge.compilation.deleteGroup': '템플릿 그룹을 삭제할까요?',
  'knowledge.compilation.usedByOthers':
    '이 그룹을 사용하는 모든 문서의 다음 실행에 적용됩니다.',
  'knowledge.compilation.saved': '저장됨',
  'knowledge.compilation.unavailable':
    '사용할 수 없는 템플릿은 저장 시 연결이 해제됩니다.',
  'knowledge.compilation.apply': '선택 저장',
  'knowledge.compilation.parse': '문서 분석',
  'knowledge.compilation.parseNote':
    '분석하면 선택한 문서의 청크와 구조가 다시 생성됩니다.',
  'knowledge.compilation.applyNote':
    '템플릿 변경 시 분석 상태가 초기화될 수 있습니다. 분석하기 전에 선택을 저장하세요.',
  'knowledge.compilation.noDocuments': '먼저 문서를 업로드하세요.',
  'knowledge.compilation.openDocuments': '문서 열기',
  'knowledge.compilation.output': '지식 베이스 결과',
  'knowledge.compilation.artifact': '위키',
  'knowledge.compilation.skill': '스킬',
  'knowledge.compilation.wikiNote':
    '위키 템플릿으로 분석한 문서에서 페이지를 생성합니다.',
  'knowledge.compilation.skillNote':
    '분석한 문서를 재사용할 수 있는 스킬 트리로 정리합니다.',
  'knowledge.compilation.run': '생성',
  'knowledge.compilation.stop': '중지',
  'knowledge.compilation.clear': '결과 삭제',
  'knowledge.compilation.clearNote':
    '지식 베이스 전체에서 이 유형의 결과를 삭제할까요? 되돌릴 수 없습니다.',
  'knowledge.compilation.running': '처리 중',
  'knowledge.compilation.queued': '요청 제출됨',
  'knowledge.compilation.complete': '완료',
  'knowledge.compilation.failed': '처리 실패',
  'knowledge.compilation.unknown':
    '변경을 확인할 수 없습니다. 새로고침 후 상태를 확인하고 다시 시도하세요.',
  'knowledge.compilation.error': '결과를 불러오지 못했습니다.',
  'knowledge.compilation.forbidden': '이 리소스에 접근할 수 없습니다.',
  'knowledge.compilation.empty': '아직 결과가 없습니다.',
  'knowledge.compilation.article': '페이지 내용',
  'knowledge.compilation.versions': '변경 이력',
  'knowledge.compilation.entities': '개체',
  'knowledge.compilation.relations': '관계',
  'knowledge.compilation.graph': '위키 링크',
  'knowledge.compilation.next': '다음 페이지',
  'knowledge.compilation.previous': '이전 페이지',
  'knowledge.compilation.changed':
    '문서가 변경되었습니다. 저장 전에 선택을 확인하세요.',
  'knowledge.library.title': '기존 파일에서 추가',
  'knowledge.library.hint':
    '“{{name}}”에 파일을 추가합니다. 다른 지식 베이스와의 연결은 유지됩니다.',
  'knowledge.library.root': '내 파일',
  'knowledge.library.datasets': '지식 베이스 파일',
  'knowledge.library.up': '상위 폴더',
  'knowledge.library.choose': '대상 폴더 선택',
  'knowledge.library.confirm': '“{{name}}”을 선택한 폴더로 이동합니다.',
  'knowledge.library.move': '이동',
  'knowledge.library.moveFile': '{{name}} 이동',
  'knowledge.library.moved': '파일을 이동했습니다.',
  'knowledge.library.here': '여기로 이동',
  'knowledge.library.empty': '이 페이지에 파일이 없습니다.',
  'knowledge.library.noFolders': '이 페이지에 하위 폴더가 없습니다.',
  'knowledge.library.linked': '이미 추가됨',
  'knowledge.library.pending': '요청됨',
  'knowledge.library.queued':
    '요청을 제출했습니다. 새로 고침하여 추가된 파일을 확인하세요.',
  'knowledge.library.add': '추가 ({{count}})',
  'knowledge.library.unselect': '{{name}} 선택 해제',
  'knowledge.compilation.conversation':
    '대화 그래프 · 대화 속 인물, 결정, 사건 연결',
  'knowledge.compilation.synopsis':
    '대화 요약 · 여러 대화에서 각 개체의 정보 종합',
  'knowledge.compilation.essence': '대화 요약 읽기',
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

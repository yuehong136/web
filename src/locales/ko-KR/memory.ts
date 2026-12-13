import english from '../en-US/memory'
import { withEnglishFallback } from './fallback'
import { translations as part0 } from './memory-1'

export const resource = withEnglishFallback(english, {
  ...part0,
  'memory.incremental.title': '증분 배치',
  'memory.incremental.description':
    '소스 그룹을 미리 본 다음 작업을 배치 단위로 제출하세요.',
  'memory.incremental.boundary':
    '분석 범위는 분석된 소스 버전을 나타냅니다. 사실과 소스 간 관계를 확인하고 후보를 직접 검토한 후 게시하세요.',
  'memory.incremental.planDetail': '현재 계획 및 하위 작업',
  'memory.incremental.previewResult': '소스 미리보기 및 현재 분석 범위',
  'memory.incremental.sourcePlan': '계획된 하위 작업 소스 그룹 ({{count}})',
  'memory.incremental.childOrdinal': '하위 작업 {{ordinal}}',
  'memory.incremental.primary_sources': '기본 소스 버전',
  'memory.incremental.context_sources': '지정한 컨텍스트 버전',
  'memory.incremental.progressBoundary':
    '현재 계획에서 분석이 확인된 작업만 집계합니다. 유효한 빈 결과도 포함되며 후보 검토와 게시는 별도로 진행해야 합니다.',
  'memory.incremental.progress.analyzed': '분석된 하위 작업',
  'memory.incremental.queue.progress':
    '하위 작업 {{done}} / {{total}}개 분석됨',
  'memory.incremental.queue.plan':
    '소스 {{sources}}개를 {{jobs}}개 배치로 나누어 분석할 예정입니다.',
  'memory.incremental.queue.blocked': '차단된 소스 {{blocked}}개',
  'memory.incremental.queue.modelFailure':
    '모델 분석에 실패했습니다. 모델 설정과 작업 상태를 확인하세요.',
  'memory.incremental.queue.budget':
    '입력 예산을 초과했습니다. 토큰 한도를 조정한 후 다시 미리 보세요.',
  'memory.incremental.queue.failure':
    '분석에 실패했습니다. 원래 작업의 세부 정보를 확인하세요.',
  'memory.incremental.queue.unknown':
    '결과가 확인되지 않았습니다. 먼저 최신 상태를 확인하세요.',
  'memory.incremental.queue.attention': '확인 필요',
  'memory.incremental.queue.active': '진행 중',
  'memory.incremental.queue.waiting': '제출 대기 중',
  'memory.incremental.queue.analyzed': '분석됨',
  'memory.incremental.queue.canceled': '취소됨',
  'memory.incremental.queue.inspect': '원래 작업 보기',
  'memory.incremental.queue.identifiers': '계획 ID 및 상태별 작업 수',
  'memory.incremental.queue.batchId': '하위 작업 ID',
  'memory.incremental.queue.staleHint':
    '소스 또는 설정이 변경되었습니다. 현재 범위를 다시 미리 보세요.',
  'memory.incremental.runBoundary':
    '지정한 수만큼만 제출합니다. 새로고침해도 같은 작업 및 작업 ID가 유지되며 다시 제출되지 않습니다.',
  'memory.incremental.runLimit': '한 번에 제출할 하위 작업 수',
  'memory.incremental.submitChildren': '하위 작업 제출',
  'memory.incremental.openChild': '원래 작업 검토',
  'memory.incremental.cancelPlan': '미완료 계획 및 후보 취소',
  'memory.incremental.batchStates.planned': '계획됨',
  'memory.incremental.batchStates.created': '작업 생성됨',
  'memory.incremental.batchStates.submitted': '분석 제출됨',
  'memory.incremental.batchStates.running': '실행 중',
  'memory.incremental.batchStates.analyzed': '분석 확인됨',
  'memory.incremental.batchStates.failed': '실패',
  'memory.incremental.batchStates.canceled': '취소됨',
  'memory.incremental.batchStates.blocked': '지연 또는 차단됨',
  'memory.incremental.batchStates.stale': '만료됨',
  'memory.incremental.batchStates.unknown': '미확인',
})

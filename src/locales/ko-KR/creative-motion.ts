export const motionLabels = {
  'creative.pgWalkAI': 'AI 동선 · Kimodo',
  'creative.pgSequence': '동작 연출',
  'creative.pgRetime': '잡는 시점만 수정',
  'creative.pgMoves': '모션',
  'creative.pgMotionTools': '모션 감독',
  'creative.pgNewWalk': '동선 생성',
  'creative.pgNewBlock': '동작 연출',
  'creative.pgShiftGrip': '잡기 조절',
  'creative.pgWalkPrompt':
    '오른발부터 80cm 걸어 받침대 앞에 멈추고 천구를 내려다봐. 천구는 그대로 둬.',
  'creative.pgBlockPrompt':
    '제자리에서 천구를 보고 왼손을 뻗어 이 샷의 32프레임에 닿은 뒤 잠시 멈췄다가 들어 올리며 살짝 돌아서.',
  'creative.pgDelayPrompt':
    '선택 구간에서만 잠시 망설이듯 접촉과 들어 올리기를 모두 {{n}}프레임 늦춰.',
  'creative.pgWalkScope':
    'GPT가 착지점을 정하고 로컬 Kimodo가 보행을 생성해 현재 골격에 적용합니다. 카메라와 조명은 유지됩니다.',
  'creative.pgBlockScope':
    '감독이 동작과 무게중심, 접촉을 정하고 로컬에서 계산합니다. 카메라와 조명은 유지됩니다.',
  'creative.pgHandScope':
    '손을 뻗는 쪽 팔과 잡는 시점만 바꿉니다. 구간 밖 동작, 발걸음과 카메라는 유지됩니다.',
  'creative.pgWalkNeeds':
    '60~144프레임 전체 샷을 선택하고 하체 트랙 잠금을 해제하세요.',
  'creative.pgHandNeeds':
    '잡기 동작 전체를 포함하고 해당 팔을 잠금 해제하세요. 최대 48프레임입니다.',
  'creative.pgWaitingMotion': '동작 저장됨 · 로컬 추론 대기 중',
  'creative.pgSampling': 'Kimodo 보행 생성 중',
  'creative.pgMapping': '골격 변환 및 접촉 확인 중',
  'creative.pgResumeLocal': '로컬 생성 계속',
  'creative.pgPaidDone':
    '사용량이 기록되었습니다. 재개 시 로컬 모션 모델만 실행됩니다.',
  'creative.locomotion_interrupted':
    '로컬 생성이 중단되었습니다. 동작 설정은 저장되었습니다.',
  'creative.locomotion_unavailable':
    '로컬 모션 모델이 준비되지 않았습니다. 설치를 확인하거나 모션 라이브러리를 사용하세요.',
  'creative.motion_infeasible':
    '동작을 적용할 수 없습니다. 길이, 골격, 접촉과 트랙 잠금을 확인하세요.',
  'creative.pgGaitSummary': '{{n}}걸음 · {{samples}}개 샘플 → {{frames}}프레임',
  'creative.pgMappingLimits': '트랙 {{n}}개가 관절 한계에 도달했습니다',
  'creative.pgMotionSeed': '시드 {{n}}',
  'creative.pgGripShift': '접촉 {{from}} → {{to}}프레임',
  'creative.pgTouchAt': '접촉 {{from}} · 들기 {{to}}',
  'creative.pgPlantL': '왼발',
  'creative.pgPlantR': '오른발',
  'creative.pgPalm': '손바닥',
  'creative.pgAnchorNative': 'Blender · 최대 고정점 오차',
  'creative.pgAnchorRow': '{{n}}프레임 · {{mm}} mm',
  'creative.pgNumericScope':
    '로컬 추론에는 이동 거리, 첫발, 샘플 수, 시드만 전달됩니다. 적용 전에 결과를 확인할 수 있습니다.',
}

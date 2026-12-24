export const translations = {
  'agent.allowAnonymous': '익명 요청 허용',
  'agent.anonymousWarning':
    '켜면 이 URL을 아는 누구나 워크플로를 실행할 수 있습니다. 인증되지 않은 요청을 차단하려면 꺼 두세요.',
  'agent.sqlHostLimit':
    '데이터베이스 호스트의 IP 주소는 공인 주소여야 합니다. 로컬 및 사설 네트워크는 차단됩니다.',
  'agent.webhookRejected':
    '테스트 요청이 거부되었습니다. 소유권, 인증 및 저장된 웹훅 설정을 확인하세요.',
  'agent.httpLimits':
    '공개된 HTTP 또는 HTTPS 주소를 사용하세요. 리디렉션은 차단됩니다. 프록시를 사용할 때는 대상이 공인 IP여야 하며, 프록시 URL에 경로나 인증 정보를 넣을 수 없습니다.',
  'agent.thinkingPolicy.label': '추론 모드',
  'agent.thinkingPolicy.enabled': '켜짐',
  'agent.thinkingPolicy.disabled': '꺼짐',
  'agent.thinkingPolicy.default': '시스템 기본값',
  'agent.thinkingPolicy.description':
    '추론 모드를 지원하는 Qwen, Kimi, GLM 모델에 적용됩니다. Qwen 3에서는 기본적으로 꺼져 있습니다.',
  'agent.fileChunks.label': '파일 청크',
  'agent.fileChunks.description':
    '업로드한 파일을 텍스트 청크로 나누어 이후 단계에서 사용합니다. 지식 베이스에는 추가되지 않습니다.',
  'agent.fileChunks.method': '문서 유형',
  'agent.fileChunks.uploads': '업로드한 파일',
  'agent.fileChunks.inputs': '원본 파일',
  'agent.fileChunks.required': '파일 입력을 선택하세요.',
  'agent.fileChunks.language': '문서 언어',
  'agent.fileChunks.english': '영어',
  'agent.fileChunks.chinese': '중국어',
  'agent.fileChunks.from_page': '시작 페이지',
  'agent.fileChunks.to_page': '마지막 페이지',
  'agent.fileChunks.last': '파일 끝',
  'agent.fileChunks.invalid':
    '마지막 페이지는 시작 페이지보다 앞설 수 없습니다.',
  'agent.fileChunks.parsers.naive': '일반',
  'agent.fileChunks.parsers.paper': '논문',
  'agent.fileChunks.parsers.book': '도서',
  'agent.fileChunks.parsers.presentation': '슬라이드',
  'agent.fileChunks.parsers.manual': '설명서',
  'agent.fileChunks.parsers.laws': '법률 문서',
  'agent.fileChunks.parsers.qa': '질문과 답변',
  'agent.fileChunks.parsers.table': '표',
  'agent.fileChunks.parsers.resume': '이력서',
  'agent.fileChunks.parsers.picture': '이미지',
  'agent.fileChunks.parsers.one': '파일 전체',
  'agent.fileChunks.parsers.audio': '오디오',
  'agent.fileChunks.parsers.email': '이메일',
  'agent.fileChunks.parsers.tag': '태그',
  'agent.sharedTools.label': '사용한 도구',
  'agent.sharedTools.empty':
    '표시할 도구 실행 단계가 없습니다. 실행 기록이 만료되었을 수 있습니다.',
  'agent.sharedTools.failed': '도구 실행 단계를 불러오지 못했습니다.',
  'agent.sharedTools.denied': '이 링크로는 도구 실행 단계를 볼 수 없습니다.',
} as const

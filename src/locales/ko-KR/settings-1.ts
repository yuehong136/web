export const translations = {
  'settings.models.sync.edited': '수정됨',
  'settings.models.form.clearOptions': '저장된 파서 설정과 인증 정보 삭제',
  'settings.models.form.apiKeyPlaceholder': 'API 키 입력',
  'settings.models.form.fishReferenceHint':
    '비워 두면 선택한 모델이나 기본 음성을 사용합니다.',
  'settings.models.form.pickAlgorithm': '알고리즘 선택',
  'settings.models.form.privateProject': '프로젝트 ID 저장됨',
  'settings.models.form.savedCredential': '저장됨. 그대로 두려면 비워 두세요.',
  'settings.models.form.replaceCredential':
    '설정을 변경하려면 새 인증 정보를 모두 입력하세요.',
  'settings.models.form.endpointError':
    '인증 정보, 쿼리 매개변수, 프래그먼트가 없는 HTTP 또는 HTTPS 주소를 입력하세요.',
  'settings.models.form.invalidOptions':
    '필수 항목과 요청 제한 시간을 확인하세요.',
  'settings.models.form.accessId': '액세스 키 ID',
  'settings.models.batchTest.check': '모델 테스트 ({{count}})',
  'settings.models.batchTest.retry': '실패한 모델 재시도 ({{count}})',
  'settings.models.batchTest.progress': '테스트 중 {{done}} / {{total}}',
  'settings.models.batchTest.result': '성공 {{passed}} · 실패 {{failed}}',
  'settings.models.batchTest.stop': '중지',
  'settings.models.batchTest.stopped': '중지됨. ',
  'settings.models.batchTest.checking': '연결 테스트 중',
  'settings.models.batchTest.queued': '테스트 대기 중',
  'settings.models.batchTest.detail':
    '현재 결과에서 활성화된 모델에 테스트 요청을 보냅니다. 이미지 및 동영상 생성을 포함한 호출에 요금이 부과될 수 있습니다.',
  'settings.models.batchTest.retryDetail':
    '실패한 모델에만 다시 요청을 보냅니다. 호출에 요금이 부과될 수 있습니다.',
  'settings.models.discovery.inferenceHint':
    'TEI 또는 TGI 서비스의 기본 주소를 /v1 없이 입력하세요. /info에서 배포된 모델을 확인합니다.',
  'settings.models.form.mistralVoiceId': '음성 ID (음성 합성 시 필수)',
  'settings.models.form.mistralVoiceHint':
    '음성이나 서비스 주소를 변경하려면 API 키를 다시 입력하세요. 주소가 같으면 음성을 비워 두어 기존 설정을 유지할 수 있습니다.',
  'settings.models.aimlapi.name': 'AIMLAPI',
  'settings.models.mistralOcr.html': 'HTML',
  'settings.models.mistralOcr.markdown': 'Markdown',
  'settings.models.aimlapi.recommended': '추천',
  'settings.models.aimlapi.connect': '계정 연결',
  'settings.models.aimlapi.open': '승인 페이지 열기',
  'settings.models.aimlapi.idle':
    'aimlapi.com에서 승인해 API 키를 채우거나 아래에 직접 붙여넣으세요.',
  'settings.models.aimlapi.starting': '승인 링크를 요청하고 있습니다…',
  'settings.models.aimlapi.waiting':
    'aimlapi.com에서 요청한 지출 한도 {{amount}}을 확인하세요. 승인 후 이 페이지가 자동으로 업데이트됩니다.',
  'settings.models.aimlapi.blocked':
    '새 창이 열리지 않았습니다. 승인 페이지를 열어 요청한 지출 한도 {{amount}}을 확인하세요.',
  'settings.models.aimlapi.check': '승인 상태 확인',
  'settings.models.aimlapi.stop': '대기 중지',
  'settings.models.aimlapi.ready':
    '키가 입력되었습니다. 모델을 찾아 추가할 항목을 선택하세요.',
  'settings.models.aimlapi.disabled':
    '계정 연결이 꺼져 있습니다. 아래에 AIMLAPI 키를 붙여넣으세요.',
  'settings.models.aimlapi.failed':
    '승인을 확인하지 못했습니다. 다시 시도하거나 아래에 키를 붙여넣으세요.',
  'settings.models.aimlapi.denied':
    '승인이 거부되었습니다. 다시 연결하거나 아래에 키를 붙여넣으세요.',
  'settings.models.aimlapi.expired':
    '승인 링크가 만료되었습니다. 다시 연결해 새 링크를 요청하세요.',
  'settings.models.aimlapi.cancelled':
    '승인 창이 닫혔습니다. 다시 연결하거나 아래에 키를 붙여넣으세요.',
  'settings.models.aimlapi.custom':
    '이 주소 전용 키를 사용하세요. 계정 연결은 기본 주소에서만 사용할 수 있습니다.',
  'settings.models.mistralOcr.description':
    'PDF에서 텍스트와 표를 추출합니다. 연결 확인 시 문서를 업로드하지 않습니다.',
  'settings.models.mistralOcr.keyRequired': 'Mistral API 키를 붙여넣으세요.',
  'settings.models.mistralOcr.invalidUrl':
    '인증 정보, 쿼리 매개변수, 프래그먼트가 없는 HTTP 또는 HTTPS URL을 입력하세요.',
  'settings.models.mistralOcr.tables': '표 형식',
  'settings.models.mistralOcr.headers': '페이지 머리글 및 바닥글 유지',
  'settings.models.regions.cn': '중국',
  'settings.models.regions.intl': '국제',
  'settings.models.regions.cnBackup': '중국 (예비)',
  'settings.models.regions.intlBackup': '국제 (예비)',
  'settings.models.regions.newKey':
    '새 지역 또는 엔드포인트의 API 키를 입력하세요.',
  'settings.models.regions.endpointHint':
    '기본 URL을 비워 두면 선택한 리전의 공식 엔드포인트를 사용합니다. 직접 입력한 기본 URL이 우선합니다.',
  'settings.models.defaultsGuide': 'RAGFlow 모델 설정 가이드',
  'settings.admin.users.order.original': '기본 순서',
  'settings.admin.users.order.newest': '최신순',
  'settings.admin.users.order.oldest': '오래된 순',
  'settings.admin.users.order.nameAsc': '이름 오름차순',
  'settings.admin.users.order.nameDesc': '이름 내림차순',
  'settings.admin.users.order.emailAsc': '이메일 오름차순',
  'settings.admin.users.order.emailDesc': '이메일 내림차순',

  'settings.models.somark.description':
    '데이터셋과 파이프라인에서 이 OCR 모델로 PDF 파일을 분석합니다.',
  'settings.models.somark.keyHint':
    'SoMark 클라우드에는 키가 필요합니다. 자체 호스팅 서비스는 관리자에게 확인하세요.',
  'settings.models.somark.cloudKeyRequired':
    'SoMark 클라우드 API 키를 입력하세요.',
  'settings.models.somark.invalidUrl':
    '인증 정보, 쿼리 매개변수, 프래그먼트 없이 HTTP 또는 HTTPS 기본 URL을 입력하세요.',
  'settings.models.somark.advanced': '출력 및 페이지 레이아웃',
  'settings.models.somark.noImages': '이미지 제외',
  'settings.models.somark.scope': '이 OCR 모델에만 적용됩니다.',
  'settings.models.somark.somark_cs_format': '화학 구조식',
  'settings.models.somark.somark_image_format': '이미지',
  'settings.models.somark.somark_formula_format': '수식',
  'settings.models.somark.somark_table_format': '표',
  'settings.models.somark.somark_enable_text_cross_page':
    '페이지 간 텍스트 연결',
  'settings.models.somark.somark_enable_table_cross_page': '페이지 간 표 연결',
  'settings.models.somark.somark_enable_title_level_recognition':
    '제목 수준 감지',
  'settings.models.somark.somark_enable_inline_image': '인라인 이미지 포함',
  'settings.models.somark.somark_enable_table_image': '표 이미지 포함',
  'settings.models.somark.somark_enable_image_understanding':
    '이미지 설명 생성',
  'settings.models.somark.somark_keep_header_footer': '머리글 및 바닥글 유지',
  'settings.title': '설정',
  'settings.models.discovery.addCustom': '커스텀 모델 추가',
  'settings.models.discovery.previous': '이전',
  'settings.models.discovery.description':
    '새로 찾은 모델을 최대 100개까지 자동으로 선택합니다. 테스트하기 전에 선택한 모델을 확인하세요.',
  'settings.models.discovery.removeSelection': '선택에서 {{name}} 제외',
  'settings.models.discovery.thinking': '추론',
  'settings.models.form.optional': '선택 사항',
  'settings.models.deletion.types.ImageBatch': '진행 중인 이미지 작업',
  'settings.models.deletion.types.VideoJob': '진행 중인 동영상 작업',
  'settings.models.deletion.resolve':
    '이미지 및 동영상 작업이 끝날 때까지 기다린 후 아래 설정에서 모델을 교체하세요. 영향을 받는 앱을 다시 게시한 후 삭제하세요. 삭제한 설정, 이전 버전 및 대화 스냅샷은 삭제를 차단하지 않습니다.',
  'settings.models.form.modelType': '모델 유형',
  'settings.models.form.modelName': '모델 이름',
  'settings.models.form.secretKey': '시크릿 키',
  'settings.models.form.projectId': '프로젝트 ID',
  'settings.models.form.modelId': '모델 ID',
  'settings.models.form.apiServer': 'API 서버',
  'settings.models.form.groupId': '그룹 ID',
  'settings.models.connection.probe.partial':
    '일부 모델만 테스트를 통과했습니다. 저장하면 선택한 모델이 모두 포함됩니다.',
  'settings.models.connection.probe.scope':
    '선택한 모델을 각각 테스트하고 저장할 때 다시 테스트합니다. 제공업체에서 요금을 부과할 수 있습니다.',
  'settings.models.connection.probe.timeout':
    '연결 테스트 시간이 초과되었습니다. 다시 시도하세요.',
  'settings.models.connection.probe.skipped':
    '테스트를 시작하기 전에 제한 시간이 지났습니다.',
  'settings.models.connection.probe.network': '제공업체에 연결할 수 없습니다.',
  'settings.models.connection.probe.empty':
    '모델이 유효한 응답을 반환하지 않았습니다.',
  'settings.models.connection.probe.unavailable':
    '이 모델 또는 기능을 사용할 수 없습니다.',
  'settings.models.connection.probe.rejected':
    '제공업체가 요청을 거부했습니다.',
  'settings.models.connection.probe.failed': '모델 테스트에 실패했습니다.',
  'settings.models.connection.validate': '연결 테스트',
  'settings.models.connection.verifiedModel':
    '{{name}} 모델로 연결을 확인했습니다.',
  'settings.models.connection.invalid':
    '연결 테스트에 실패했습니다. 설정을 확인한 후 다시 시도하세요.',
  'settings.models.instances.nameTaken':
    '이 공급업체에 같은 이름의 인스턴스가 있습니다. 다른 이름을 입력하세요.',
  'settings.models.instances.invalidName':
    '이름에 @ 또는 /를 사용할 수 없으며 . 또는 ..만 입력할 수 없습니다.',
  'settings.models.localModel.editTitle': '{{provider}} 모델 편집',
  'settings.models.allProviders': '전체',
  'settings.models.instances.name': '인스턴스 이름',
  'settings.models.instances.editModelTypes': '모델 편집',
  'settings.models.instances.modelTypeRequired':
    '모델 유형을 하나 이상 선택하세요.',
  'settings.models.instances.maxTokens': '최대 토큰 수(0 허용)',
  'settings.models.instances.failed':
    '변경 사항을 저장하지 못했습니다. 구성을 확인한 후 다시 시도하세요. 입력한 내용은 유지됩니다.',
  'settings.models.volcEngine.modelId': '모델 ID',
  'settings.models.localModel.type': '모델 유형',
  'settings.models.localModel.name': '모델 이름',
  'settings.models.paddleOCR.modelType': '모델 유형',
  'settings.models.defaultFields.embedding.label': 'Embedding 모델',
  'settings.groups.workspace': '작업 공간',
  'settings.groups.account': '계정',
  'settings.groups.developer': '개발자',
  'settings.groups.system': '시스템',
  'settings.groups.admin': '관리',
  'settings.admin.actions.createUser': '새 사용자',
  'settings.admin.form.email': '이메일',
  'settings.admin.form.password': '비밀번호',
  'settings.admin.form.newPassword': '새 비밀번호',
  'settings.admin.form.confirmPassword': '비밀번호 확인',
  'settings.admin.validation.emailInvalid': '유효한 이메일 주소를 입력하세요',
  'settings.admin.changePassword.title': '비밀번호 변경',
  'settings.admin.changePassword.submit': '비밀번호 저장',
  'settings.apiKeys.manager.columns.name': '이름',
  'settings.apiKeys.manager.columns.token': '토큰',
  'settings.apiKeys.manager.columns.description': '설명',
  'settings.apiKeys.manager.columns.created': '생성됨',
  'settings.apiKeys.manager.columns.updated': '업데이트됨',
  'settings.apiKeys.manager.columns.actions': '작업',
  'settings.apiKeys.create.nameLabel': '이름',
  'settings.apiKeys.create.descriptionLabel': '설명',
  'settings.apiKeys.actions.regenerate': '재생성',
  'settings.apiKeys.actions.delete': '삭제',
  'settings.profileDescription': '아바타, 개인 정보 및 계정 보안을 관리하세요.',
  'settings.profile.accountInfo': '계정 정보',
  'settings.profile.avatar': '아바타',
  'settings.profile.avatarHint': '최대 4 MB의 이미지 파일.',
  'settings.profile.displayName': '표시 이름',
  'settings.profile.namePlaceholder': '표시 이름을 입력하세요',
  'settings.profile.email': '로그인 이메일',
  'settings.profile.emailHint': '로그인 이메일은 변경할 수 없습니다.',
  'settings.profile.timeZone': '시간대',
  'settings.profile.timeZonePlaceholder': '시간대를 선택하세요',
  'settings.profile.edit': '프로필 편집',
  'settings.profile.saveChanges': '변경 사항 저장',
  'settings.profile.security': '계정 보안',
  'settings.profile.password': '비밀번호',
  'settings.profile.passwordHint':
    '계정을 보호하기 위해 고유한 비밀번호를 사용하세요.',
  'settings.profile.changePassword': '비밀번호 변경',
  'settings.profile.passwordDescription':
    '저장 후 새 비밀번호로 다시 로그인하세요.',
  'settings.profile.currentPassword': '현재 비밀번호',
  'settings.profile.newPassword': '새 비밀번호',
  'settings.profile.confirmPassword': '새 비밀번호 확인',
  'settings.profile.passwordLength': '8자 이상 입력하세요.',
  'settings.profile.savePassword': '비밀번호 저장',
  'settings.profile.showPassword': '{{field}} 표시',
  'settings.profile.hidePassword': '{{field}} 숨기기',
  'settings.profile.loading': '프로필 불러오는 중',
  'settings.profile.loadFailed': '프로필을 불러오지 못했습니다',
  'settings.profile.loadFailedDescription': '계정 정보를 다시 불러오세요.',
  'settings.profile.loadingDescription': '계정 정보를 불러오는 중입니다.',
  'settings.profile.updated': '프로필이 업데이트되었습니다',
  'settings.profile.saveFailed':
    '프로필을 저장하지 못했습니다. 다시 시도하세요.',
  'settings.profile.incomplete': '저장하기 전에 계정 정보를 확인하세요.',
  'settings.profile.passwordUpdated':
    '비밀번호가 변경되었습니다. 다시 로그인하세요.',
  'settings.profile.passwordFailed':
    '비밀번호를 변경하지 못했습니다. 다시 시도하세요.',
  'settings.profile.passwordInvalid':
    '입력한 비밀번호를 확인하고 다시 시도하세요.',
  'settings.profile.validation.timeZoneRequired': '시간대를 선택하세요.',
  'settings.profile.validation.currentPasswordRequired':
    '현재 비밀번호를 입력하세요.',
  'settings.profile.validation.newPasswordLength':
    '새 비밀번호는 8자 이상이어야 합니다.',
  'settings.profile.validation.confirmPasswordLength':
    '비밀번호 확인은 8자 이상이어야 합니다.',
  'settings.profile.validation.passwordMismatch':
    '비밀번호가 일치하지 않습니다.',
  'settings.logout': '로그아웃',
  'settings.loginMethods.description':
    '한 계정으로 여러 방법으로 로그인할 수 있습니다. 최소 하나는 남겨 두세요.',
  'settings.loginMethods.section': '로그인 방법',
  'settings.loginMethods.linked': '{{provider}} · 연결됨',
  'settings.loginMethods.lastUsed': '{{name}} · 마지막 사용 {{time}}',
  'settings.loginMethods.linkedOn': '{{name}} · {{time}}에 연결',
  'settings.loginMethods.organization': '조직 {{org}}',
  'settings.loginMethods.notLinked': '연결 안 됨',
  'settings.loginMethods.link': '{{provider}} 연결',
  'settings.loginMethods.unlink': '연결 해제',
  'settings.loginMethods.onlyMethod': '유일한 로그인 방법입니다',
  'settings.loginMethods.onlyMethodHint':
    '유일한 로그인 방법이라 해제할 수 없음',
  'settings.loginMethods.password': '비밀번호',
  'settings.loginMethods.passwordNotSet': '설정 안 됨',
  'settings.loginMethods.changePassword': '비밀번호 변경',
  'settings.loginMethods.footnote':
    '{{provider}} 연결을 해제하면 비밀번호로만 로그인할 수 있습니다. {{provider}}를 다시 쓰려면 여기서 연결하세요. {{brand}}는 이메일로 계정을 자동 연결하지 않습니다.',
  'settings.loginMethods.linkedNotice':
    '{{provider}}가 연결되었습니다. 이제 이 방법으로 로그인할 수 있습니다.',
  'settings.loginMethods.linkUnavailable':
    '지금은 {{provider}} 로그인을 사용할 수 없습니다. 잠시 후 다시 시도하거나 관리자에게 문의하세요.',
  'settings.loginMethods.linkFailed':
    '연결을 시작하지 못했습니다. 다시 시도하세요.',
  'settings.loginMethods.unlinkTitle': '{{provider}} 연결을 해제할까요?',
  'settings.loginMethods.unlinkDescription':
    '이 {{provider}} 계정으로는 더 이상 로그인할 수 없습니다. 나중에 여기서 다시 연결할 수 있습니다.',
  'settings.loginMethods.unlinked': '{{provider}} 연결을 해제했습니다.',
  'settings.loginMethods.unlinkLast':
    '계정의 유일한 로그인 방법이라 해제할 수 없습니다.',
  'settings.loginMethods.unlinkFailed':
    '연결을 해제하지 못했습니다. 다시 시도하세요.',
  'settings.loginMethods.managed': '조직에서 관리',
  'settings.loginMethods.managedHint':
    '소속 조직의 기업 연결이 관리하므로 여기서 해제할 수 없음',
  'settings.loginMethods.unlinkManaged':
    '이 로그인 방법은 소속 조직의 기업 연결이 관리하므로 해제할 수 없습니다.',
  'settings.loginMethods.loading': '로그인 방법을 불러오는 중…',
  'settings.loginMethods.loadFailed': '로그인 방법을 불러오지 못했습니다',
  'settings.loginMethods.loadFailedDescription':
    '연결을 확인하고 다시 시도하세요.',
  'settings.loginSignup.description':
    '누가 어떤 방법으로 {{brand}}에 로그인할지 정합니다. 배포 설정에 적힌 항목은 여기서 읽기 전용입니다.',
  'settings.loginSignup.save': '변경 사항 저장',
  'settings.loginSignup.saved': '로그인 설정을 저장했습니다.',
  'settings.loginSignup.saveFailed':
    '저장하지 못했습니다. 입력값을 확인하고 다시 시도하세요.',
  'settings.loginSignup.adminLogout': '관리자 로그아웃',
  'settings.loginSignup.loading': '로그인 설정을 불러오는 중…',
  'settings.loginSignup.loadFailed': '로그인 설정을 불러오지 못했습니다',
  'settings.loginSignup.loadFailedDescription':
    '관리자 서비스가 실행 중인지 확인한 뒤 다시 시도하세요.',
  'settings.loginSignup.deploymentLocked': '배포 설정',
  'settings.loginSignup.deploymentHint':
    '배포 설정(service_conf.yaml)에서 관리합니다. 그곳에서 변경하세요.',
  'settings.loginSignup.problems.needs-credentials':
    '로그인을 켜려면 App ID, App Secret, 리디렉션 URI를 입력하세요.',
  'settings.loginSignup.problems.app-id-needs-secret':
    'App ID를 바꾸면 그 앱의 App Secret이 필요합니다. 새 앱의 Secret을 입력하세요.',
  'settings.loginSignup.problems.redirect-uri':
    '리디렉션 URI는 전체 http(s) 주소여야 합니다.',
  'settings.loginSignup.feishu.description':
    '앱의 App ID와 App Secret만 있으면 됩니다. 기업 연결은 필요 없습니다.',
  'settings.loginSignup.feishu.ready': '정상',
  'settings.loginSignup.feishu.notReady': '미완료',
  'settings.loginSignup.feishu.off': '꺼짐',
  'settings.loginSignup.feishu.enabled': '{{provider}} 로그인 제공',
  'settings.loginSignup.feishu.enabledHint':
    '로그인 페이지에 “{{provider}}(으)로 계속”이 표시됩니다.',
  'settings.loginSignup.feishu.region': '지역',
  'settings.loginSignup.feishu.appIdHint':
    '{{provider}} 개발자 콘솔 › 자격 증명 및 기본 정보',
  'settings.loginSignup.feishu.secretHint':
    '암호화되어 저장되며 쓰기 전용입니다. 저장 후에는 다시 표시되지 않습니다.',
  'settings.loginSignup.feishu.secretUnreadable':
    '저장된 App Secret을 복호화할 수 없습니다(암호화 키가 바뀜). 다시 입력하세요.',
  'settings.loginSignup.feishu.secretNoKey':
    '암호화 키가 설정되지 않아 여기서 App Secret을 저장할 수 없습니다. channels.control.secret_encryption_key를 설정하거나 Secret을 배포 설정에 넣으세요.',
  'settings.loginSignup.feishu.secretSaved': '저장됨',
  'settings.loginSignup.feishu.replaceSecret': '교체',
  'settings.loginSignup.feishu.clearSecret': '삭제',
  'settings.loginSignup.feishu.secretWillClear': '저장하면 삭제됨',
  'settings.loginSignup.feishu.undo': '되돌리기',
  'settings.loginSignup.feishu.redirectUri': '리디렉션 URI',
  'settings.loginSignup.feishu.redirectUriHint':
    '{{provider}} 개발자 콘솔 › 보안 설정 › 리디렉션 URL에 추가하세요.',
  'settings.loginSignup.feishu.useSuggested': '이 사이트 주소 사용',
  'settings.loginSignup.feishu.copyRedirectUri': '리디렉션 URI 복사',
  'settings.loginSignup.feishu.copied': '복사됨',
  'settings.loginSignup.feishu.scopes':
    '추가 권한은 필요 없습니다. 로그인은 이름, 아바타, open_id, tenant_key만 읽습니다. 계정은 open_id로 연결되며 이메일로 매칭하지 않습니다.',
  'settings.loginSignup.newUsers.title': '신규 사용자',
  'settings.loginSignup.newUsers.description':
    '{{provider}} 계정이 처음 와서 여기에 계정이 없을 때 어떻게 할지 정합니다.',
  'settings.loginSignup.newUsers.default': '기본값',
  'settings.loginSignup.newUsers.modes.closed.label': '닫힘',
  'settings.loginSignup.newUsers.modes.closed.description':
    '기존 계정을 연결하거나 관리자가 계정을 만들어야 합니다.',
  'settings.loginSignup.newUsers.modes.approval.label': '관리자 승인',
  'settings.loginSignup.newUsers.modes.approval.description':
    '먼저 신청하고 승인되면 들어올 수 있습니다. 승인 전에는 계정을 만들지 않습니다.',
  'settings.loginSignup.newUsers.modes.open.label': '열림',
  'settings.loginSignup.newUsers.modes.open.description':
    '처음 로그인하면 바로 계정이 만들어집니다.',
  'settings.loginSignup.newUsers.tenants': '허용된 {{provider}} 조직',
  'settings.loginSignup.newUsers.tenantsHint':
    '자체 개발 앱은 원래 자기 조직의 사용 범위 안 구성원만 받습니다. 스토어 앱을 쓸 때 여기서 tenant_key로 조직을 제한하세요.',
  'settings.loginSignup.newUsers.tenantsPlaceholder':
    'tenant_key 입력 후 Enter',
  'settings.loginSignup.newUsers.tenantsAny':
    '앱이 허용하는 모든 조직이 로그인할 수 있습니다.',
  'settings.loginSignup.requests.title': '가입 신청',
  'settings.loginSignup.requests.description':
    '승인되면 다시 로그인해 바로 들어올 수 있습니다.',
  'settings.loginSignup.requests.loading': '신청을 불러오는 중…',
  'settings.loginSignup.requests.loadFailed': '신청을 불러오지 못했습니다.',
  'settings.loginSignup.requests.empty': '대기 중인 신청이 없습니다.',
  'settings.loginSignup.requests.approve': '승인',
  'settings.loginSignup.requests.reject': '거절',
  'settings.loginSignup.requests.approved':
    '{{name}}님을 승인했습니다. 계정이 준비되었습니다.',
  'settings.loginSignup.requests.rejected': '{{name}}님을 거절했습니다.',
  'settings.loginSignup.requests.failed':
    '신청을 처리하지 못했습니다. 다시 시도하세요.',
  'settings.loginSignup.requests.failures.already_decided':
    '{{name}}님의 신청은 이미 처리되었습니다.',
  'settings.loginSignup.requests.failures.identity_in_use':
    '{{name}}님의 계정은 이미 다른 계정에 연결되어 있습니다.',
  'settings.loginSignup.requests.failures.not_found':
    '{{name}}님의 신청이 더 이상 없습니다.',
  'settings.loginSignup.requests.page': '{{page}} / {{pages}} 페이지',
  'settings.loginSignup.requests.previous': '이전',
  'settings.loginSignup.requests.next': '다음',
  'settings.loginSignup.enterprise.title': '기업 연결',
  'settings.loginSignup.enterprise.description':
    '켜면 해당 조직 구성원이 {{provider}}(으)로 웹에 로그인할 때 기업 연결을 거칩니다. 기업 연결의 프로비저닝 방식과 주소록이 판단하며, 위의 신규 사용자와 허용 조직 설정은 적용되지 않습니다. 끄면 위 설정으로 돌아갑니다.',
  'settings.loginSignup.enterprise.loading': '기업 연결을 불러오는 중…',
  'settings.loginSignup.enterprise.loadFailed':
    '기업 연결을 불러오지 못했습니다.',
  'settings.loginSignup.enterprise.empty':
    '아직 {{provider}} 기업 연결이 없습니다. 채널에서 {{provider}} 봇을 연결하고 기업 ID를 설정하면 여기에 표시됩니다.',
  'settings.loginSignup.enterprise.unnamed': '이름 없는 조직',
  'settings.loginSignup.enterprise.channels': '채널: {{channels}}',
  'settings.loginSignup.enterprise.noChannels': '연결된 채널 없음',
  'settings.loginSignup.enterprise.toggle':
    '{{org}}의 웹 로그인에 기업 연결 사용',
  'settings.loginSignup.enterprise.modes.jit': '구성원 자동 생성',
  'settings.loginSignup.enterprise.modes.link_only': '기존 계정 연결만 허용',
  'settings.loginSignup.enterprise.modes.preprovisioned':
    '관리자가 설정한 사람만 허용',
  'settings.loginSignup.enterprise.modes.none': '프로비저닝 방식 미설정',
  'settings.loginSignup.enterprise.health.pending': '확인 대기',
  'settings.loginSignup.enterprise.health.healthy': '정상',
  'settings.loginSignup.enterprise.health.degraded': '이상',
  'settings.loginSignup.enterprise.health.error': '오류',
  'settings.loginSignup.enterprise.health.disabled': '사용 중지',
  'settings.loginSignup.enterprise.unhealthy':
    '연결 상태가 정상이 아니면 이 조직의 웹 로그인은 복구되거나 여기서 끌 때까지 거부됩니다.',
  'settings.loginSignup.enterprise.unusable.login_not_configured':
    '먼저 위에서 {{provider}} 로그인의 App ID를 설정하세요.',
  'settings.loginSignup.enterprise.unusable.lark_login':
    '기업 연결은 Feishu 로그인만 지원합니다. 현재 로그인은 Lark를 사용합니다.',
  'settings.loginSignup.enterprise.unusable.other_app':
    '이 기업 연결은 다른 {{provider}} 앱을 사용합니다. 로그인 앱 자체의 연결만 웹 로그인을 처리할 수 있습니다.',
  'settings.loginSignup.enterprise.enabled':
    '이제 {{org}}의 웹 로그인은 기업 연결을 거칩니다.',
  'settings.loginSignup.enterprise.disabled':
    '{{org}}의 웹 로그인이 기본 로그인으로 돌아갔습니다.',
  'settings.loginSignup.enterprise.failed':
    '기업 연결을 업데이트하지 못했습니다. 다시 시도하세요.',
  'settings.loginSignup.enterprise.failures.other_app':
    '{{org}}의 기업 연결은 로그인 앱이 아니므로 웹 로그인을 처리할 수 없습니다.',
  'settings.loginSignup.enterprise.failures.not_found':
    '{{org}}의 기업 연결이 더 이상 존재하지 않습니다.',
  'settings.models.form.vertexRegionHint':
    '동영상 생성에는 global을 사용하세요. Gemini 채팅은 eu, us 또는 us-central1 같은 단일 리전도 지원합니다.',
  'settings.models.form.vertexKeyHint':
    '서비스 계정 JSON 전체 또는 Base64로 인코딩한 값을 붙여 넣으세요.',
  'settings.models.modelCatalog.title': '모델 카탈로그',
  'settings.models.modelCatalog.hint':
    '모델 사양을 확인하세요. 모델을 사용하려면 먼저 제공업체를 연결하세요.',
  'settings.models.modelCatalog.scope': '카탈로그 범위',
  'settings.models.modelCatalog.all': '모든 모델',
  'settings.models.modelCatalog.search':
    '이름, 별칭, 제공업체 또는 유형으로 검색',
  'settings.models.modelCatalog.results': '총 {{total}}개',
  'settings.models.modelCatalog.empty':
    '이 제공업체에는 사전 설정된 모델이 없습니다.',
  'settings.models.modelCatalog.failed': '모델 카탈로그를 불러오지 못했습니다.',
  'settings.models.modelCatalog.detailFailed':
    '모델 세부 정보를 불러오지 못했습니다.',
  'settings.models.modelCatalog.aliases': '별칭',
  'settings.models.modelCatalog.provider': '제공업체',
  'settings.models.modelCatalog.modelId': '모델 ID',
  'settings.models.modelCatalog.context': '최대 토큰 수',
  'settings.models.modelCatalog.output': '최대 출력 토큰 수',
  'settings.models.modelCatalog.dimensions': '지원하는 벡터 차원',
  'settings.models.modelCatalog.maxDimension': '최대 벡터 차원',
  'settings.models.modelCatalog.tools': '도구 호출',
  'settings.models.modelCatalog.thinking': '기본적으로 추론 사용',
  'settings.models.modelCatalog.clearThinking': '추론 내용 지우기',
  'settings.models.modelCatalog.documents': '최대 문서 수',
  'settings.models.modelCatalog.characters': '최대 문자 수',
  'settings.models.modelCatalog.matched': '일치',
  'settings.models.modelCatalog.providerCount_one': '제공업체 {{count}}곳',
  'settings.models.modelCatalog.providerCount_other': '제공업체 {{count}}곳',
  'settings.models.modelCatalog.capabilities': '기능',
  'settings.models.modelCatalog.contextShort': '컨텍스트',
  'settings.models.modelCatalog.contextValue': '컨텍스트 {{value}}토큰',
  'settings.models.modelCatalog.copyModelId': '모델 ID {{name}} 복사',
  'settings.models.form.maxTokens': '최대 토큰 수(0 허용)',
  'settings.models.discovery.duplicate':
    '이미 후보 목록에 있는 모델 이름입니다.',
  'settings.models.discovery.addToSelection': '선택 목록에 추가',
  'settings.models.discovery.customModels': '사용자 지정 모델 초안',
  'settings.models.instances.add': '인스턴스 추가',
  'settings.models.instances.addModel': '모델 추가',
  'settings.models.defaultFields.rerank.label': '재정렬 모델',
  'settings.models.defaultFields.rerank.hint':
    '검색 결과의 순위를 매기는 기본 모델입니다. 재정렬을 지원하는 제공업체를 선택하세요.',
  'settings.models.defaultFields.rerank.missing':
    '설정하지 않으면 검색 결과의 순서가 유지됩니다.',
  'settings.profile.pageDescription': '이름, 아바타, 로그인 정보를 관리하세요.',
  'settings.models.imageUsage.title': '이미지 사용량',
  'settings.models.imageUsage.hint':
    '플랫폼의 이미지 요청을 UTC 날짜별로 집계합니다. 게이트웨이 사용량은 별도로 표시됩니다.',
  'settings.models.imageUsage.scope': '사용량 범위',
  'settings.models.imageUsage.mine': '내 사용량',
  'settings.models.imageUsage.tenant': '테넌트 전체',
  'settings.models.imageUsage.period': '조회 기간',
  'settings.models.imageUsage.today': '오늘',
  'settings.models.imageUsage.week': '최근 7일',
  'settings.models.imageUsage.month': '최근 30일',
  'settings.models.imageUsage.requests': '요청',
  'settings.models.imageUsage.successful': '성공',
  'settings.models.imageUsage.generated': '이미지',
  'settings.models.imageUsage.cost': '확인된 비용(USD)',
  'settings.models.imageUsage.unknown': '알 수 없음',
  'settings.models.imageUsage.missing_one':
    '요금을 알 수 없는 요청 {{count}}건은 합계에서 제외했습니다.',
  'settings.models.imageUsage.missing_other':
    '요금을 알 수 없는 요청 {{count}}건은 합계에서 제외했습니다.',
  'settings.models.imageUsage.excluded': '{{count}}건 제외',
  'settings.models.imageUsage.estimate':
    '생성 시점의 요율로 추정한 금액입니다. 최종 청구액은 제공업체의 청구서를 확인하세요.',
  'settings.models.imageUsage.breakdown': '모델 및 출처별',
  'settings.models.imageUsage.top':
    '{{count}}개 그룹 중 상위 100개를 표시합니다. 합계에는 모든 그룹이 포함됩니다.',
  'settings.models.imageUsage.requestCount_one': '요청 {{count}}건',
  'settings.models.imageUsage.requestCount_other': '요청 {{count}}건',
  'settings.models.imageUsage.imageCount_one': '이미지 {{count}}장',
  'settings.models.imageUsage.imageCount_other': '이미지 {{count}}장',
  'settings.models.imageUsage.failed': '이미지 사용량을 불러오지 못했습니다',
  'settings.models.imageUsage.empty': '이 기간에 이미지 요청이 없습니다.',
  'settings.models.imageUsage.source.agent': '에이전트',
  'settings.models.imageUsage.source.chat': '채팅',
  'settings.models.imageUsage.source.studio': '이미지 작업실',
  'settings.models.imageUsage.source.probe': '연결 테스트',
  'settings.models.imageUsage.source.other': '기타',
  'settings.models.imageUsage.operation.generate': '생성',
  'settings.models.imageUsage.operation.edit': '편집',
  'settings.models.imageUsage.operation.mask': '마스크 편집',
  'settings.models.imageUsage.operation.layers': '레이어 분리',
  'settings.modelGateway.capabilities.video_generation': '동영상 생성',
  'settings.modelGateway.endpoints.videos': '동영상 생성',
  'settings.modelGateway.overview.sampleAction': '예시 작업',
  'settings.modelGateway.overview.sampleModel': '예시 모델',
  'settings.modelGateway.overview.videoPrompt':
    '카메라가 천천히 뒤로 빠지며 등대 불빛이 파도 위를 훑는다.',
  'settings.modelGateway.overview.videoSetup':
    '이 모델에 접근할 수 있는 게이트웨이 키를 GATEWAY_API_KEY에 설정하세요. 예제를 실행하면 요금이 발생하고 output.mp4 파일이 저장됩니다. 다시 시도할 때는 중복 제출을 막기 위해 출력된 요청 ID를 VIDEO_REQUEST_ID에 설정하세요.',
  'settings.modelGateway.overview.mediaSamples':
    '이 키로 실행할 수 있는 이미지, 동영상 및 음성 예제',
  'settings.modelGateway.overview.noSample':
    '조건에 맞는 모델이 없습니다. 모델 목록에서 이 작업을 지원하는 모델을 활성화하세요.',
  'settings.modelGateway.overview.generatePrompt':
    '바닷가의 등대를 수채화로 그려 줘.',
  'settings.modelGateway.overview.editPrompt':
    '구도는 유지하고 하늘을 노을로 바꿔 줘.',
  'settings.modelGateway.overview.imageSetup':
    '이 모델에 접근할 수 있는 게이트웨이 키를 GATEWAY_API_KEY에 설정하세요. 예제를 실행하면 요금이 발생하고 반환 형식에 따라 output.png, output.jpg 또는 output.webp가 저장됩니다.',
  'settings.modelGateway.overview.editSetup':
    '현재 디렉터리에 input.png를 넣으세요.',
  'settings.modelGateway.overview.arkEdit':
    'Ark에서는 생성 엔드포인트로 참조 이미지를 보낼 수 있습니다.',
  'settings.modelGateway.overview.curlSetup':
    'POSIX 셸, UTF-8을 지원하는 curl, Python 3이 필요합니다.',
  'settings.modelGateway.keys.detail.quotaValue.imageDay':
    '일일 이미지 한도 {{value}}',
  'settings.modelGateway.keyForm.imageBudget': '일일 이미지 예산(미국 달러)',
  'settings.modelGateway.keyForm.imageLimitHint':
    '생성에 실패해도 요청한 장수가 한도에 포함됩니다. Responses의 이미지 도구를 사용할 때는 max_tool_calls를 설정하세요. 예산에는 이미지 생성과 편집, 비용이 확인된 이미지 도구 호출이 포함됩니다. 진행 중인 호출로 예산을 초과할 수 있습니다. 매일 UTC 자정에 초기화됩니다.',
  'settings.modelGateway.logs.detail.images': '생성된 이미지',
  'settings.modelGateway.logs.detail.imageTokens': '이미지 도구 토큰',
  'settings.modelGateway.logs.detail.imageCost': '이미지 도구 예상 비용',
  'settings.modelGateway.errorCodes.insufficient_quota':
    '이 키의 할당량이나 예산을 모두 사용했습니다. 한도가 초기화될 때까지 기다리세요.',
  'settings.modelGateway.limits.ipm': '분당 이미지 수',
  'settings.modelGateway.quota.usage.imageDay':
    '오늘의 이미지 {{used}} / {{quota}}',
  'settings.modelGateway.errors.invalidLimit':
    '한도와 토큰 할당량은 양의 정수로, 예산은 소수점 이하 최대 여섯 자리의 양수로 입력하세요.',
  'settings.modelGateway.logs.detail.knownCost': '확인된 총비용',
  'settings.models.form.imageModelOnly':
    '이 이미지 모델만 연결(선택 사항, 전체 모델 ID 입력)',
  'settings.models.connection.imageProbe':
    '테스트와 저장 시 선택한 이미지 생성 모델마다 이미지 한 장을 생성합니다. 요청마다 요금이 발생할 수 있습니다.',
  'settings.models.connection.instanceImageProbe':
    '연결 테스트에 이미지 모델을 사용하면 이미지 한 장이 생성되며 요금이 발생할 수 있습니다.',
  'settings.models.connection.videoProbe':
    '메타데이터 접근 권한만 확인하며 동영상을 생성하지 않습니다. 동영상 생성 권한은 제공업체에 문의하세요.',
  'settings.modelGateway.capabilities.speech2text': '음성 인식',
  'settings.modelGateway.endpoints.transcriptions': '녹음 전사',
  'settings.modelGateway.endpoints.realtime': '실시간 전사',
  'settings.modelGateway.overview.transcriptionSetup':
    '이 모델에 접근할 수 있는 게이트웨이 키를 GATEWAY_API_KEY에 설정하고 현재 디렉터리에 녹음 파일 speech.wav를 넣으세요(mp3, m4a, webm 등도 가능합니다). 예제를 실행하면 요금이 발생합니다.',
  'settings.modelGateway.overview.realtimeSetup':
    '이 모델에 접근할 수 있는 게이트웨이 키를 GATEWAY_API_KEY에 설정하고 현재 디렉터리에 speech.wav(24kHz, 모노, 16비트)를 넣으세요. 예제는 마이크 대신 이 파일을 말하는 속도로 보냅니다. 한 번에 모두 보내면 뒷부분이 누락됩니다. 예제를 실행하면 요금이 발생합니다.',
  'settings.modelGateway.models.pricePerMinute': '{{price}} / 분',
  'settings.modelGateway.models.priceHintPerMinute':
    '오디오 길이에 따라 과금됩니다(미국 달러).',
  'settings.modelGateway.models.priceHintAudio':
    '토큰 100만 개당 미국 달러: 오디오 입력 {{audioInput}} · 텍스트 입력 {{textInput}} · 텍스트 출력 {{output}}',
  'settings.modelGateway.models.settings.priceHintPerMinute':
    '이 모델은 오디오 길이에 따라 과금되며 LiteLLM 가격표 기준 분당 {{price}}입니다. 직접 지정할 수 있는 것은 토큰당 가격뿐이므로 여기서는 변경할 수 없습니다.',
  'settings.modelGateway.logs.usageAudio': '오디오 {{duration}}',
  'settings.modelGateway.logs.detail.audio': '오디오 길이',
  'settings.modelGateway.logs.csv.audioSeconds': '오디오 길이(초)',
  'settings.modelGateway.errorCodes.unsupported_session':
    '실시간 엔드포인트는 전사 세션만 제공합니다. intent=transcription으로 연결하세요.',
  'settings.modelGateway.errorCodes.session_expired':
    '세션이 허용된 최대 시간에 도달하여 종료되었습니다.',
  'settings.modelGateway.capabilities.tts': '음성 합성',
  'settings.modelGateway.endpoints.speech': '음성 합성',
  'settings.modelGateway.overview.speechPrompt':
    '배는 아홉 시 반에 떠납니다. 선착장에서 만나요.',
  'settings.modelGateway.overview.speechSetup':
    '이 모델에 접근할 수 있는 게이트웨이 키를 GATEWAY_API_KEY에 설정하세요. 음성 이름은 서비스마다 다르므로 예제의 음성을 사용할 수 없으면 해당 서비스 문서에서 찾아 바꾸세요. 예제를 실행하면 요금이 발생하고 음성 파일이 현재 디렉터리에 저장됩니다.',
  'settings.modelGateway.models.pricePerCharacters': '{{price}} / 100만 자',
  'settings.modelGateway.models.priceHintPerCharacters':
    '읽는 텍스트의 글자 수에 따라 과금됩니다(100만 자당 미국 달러).',
  'settings.modelGateway.models.priceHintSpeech':
    '토큰 100만 개당 미국 달러: 텍스트 입력 {{textInput}} · 오디오 출력 {{audioOutput}}',
  'settings.modelGateway.models.settings.priceHintPerCharacters':
    '이 모델은 텍스트 길이에 따라 과금되며 LiteLLM 가격표 기준 100만 자당 {{price}}입니다. 직접 지정할 수 있는 것은 토큰당 가격뿐이므로 여기서는 변경할 수 없습니다.',
  'settings.modelGateway.logs.usageCharacters': '{{characters}}자',
  'settings.modelGateway.logs.detail.firstSound': '첫 소리 {{value}}',
  'settings.modelGateway.logs.detail.noFirstSound': '전송된 소리 없음',
  'settings.modelGateway.logs.detail.characters': '읽을 글자 수',
  'settings.modelGateway.logs.detail.wording': '읽은 내용',
  'settings.modelGateway.logs.detail.wordingDiffers':
    '읽은 내용이 원문과 다릅니다',
  'settings.modelGateway.logs.csv.inputCharacters': '읽을 글자 수',
} as const

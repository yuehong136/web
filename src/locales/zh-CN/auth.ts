export const authResource = {
  auth: {
    login: {
      email: '邮箱地址',
      emailPlaceholder: 'zhangsan@example.com',
      password: '密码',
      passwordPlaceholder: '请输入您的密码',
      noAccount: '还没有账户？',
      register: '立即注册',
      showPassword: '显示密码',
      hidePassword: '隐藏密码',
      validation: {
        email: '请输入有效的邮箱地址',
        password: '密码至少 4 位',
      },
    },
    frame: {
      toggleTheme: '切换深浅色',
    },
    conversation: {
      greeting: {
        morning: '早上好，先确认一下你是谁。',
        afternoon: '下午好，先确认一下你是谁。',
        evening: '晚上好，先确认一下你是谁。',
      },
      description:
        '{{brand}} 连接着组织的知识库、Agent 与模型。登录后直接开始提问。',
      expiredTitle: '你离开了一会儿，登录过期了。',
      expiredDescription: '重新确认身份后，回到你刚才的位置。',
      emailLabel: '工作邮箱',
      emailPlaceholder: '输入工作邮箱',
      emailPlaceholderFeishu: '输入工作邮箱，或用下方的{{provider}}继续',
      continue: '继续',
      changeEmail: '更改',
      passwordRequired: '请输入密码',
      wrongPassword: '邮箱或密码不对，再试一次。',
      wrongPasswordFeishu:
        '邮箱或密码不对。关联过{{provider}}的话，用{{provider}}登录就不需要密码。',
      feishuOn:
        '这里开启了{{provider}}登录，用{{provider}}继续不用输密码；也可以输入密码。',
      continueWith: '用{{provider}}继续',
      enterPassword: '输入密码',
      continueAs: '以 {{name}} 继续',
      rememberedHint: '这台设备上次用{{provider}}登录的账号',
      openingFeishu: '好，正在打开{{provider}}授权页…',
      openingFeishuHint:
        '已登录{{provider}}网页版时会一键返回；未登录可以在授权页扫码。',
      feishuFailed: '没能连上服务器，稍后再试。',
      noMethods: '这里还没有开启任何登录方式，请联系管理员。',
      enterToContinue: '继续',
      selfHosted: '私有化部署 · 数据留在你的环境',
      noAccountFeishu: '没有账号？用{{provider}}继续，按提示申请开通。',
      noAccountAskAdmin: '没有账号？请向管理员申请。',
    },
    feishu: {
      provider: {
        feishu: '飞书',
        lark: 'Lark',
      },
      fallbackName: '朋友',
      checking: '正在确认你的身份…',
      checkingHint: '校验这次登录，读取{{provider}}账号标识。',
      moments: {
        'signed-in': {
          title: '欢迎回来，{{name}}。',
          description: '正在进入 {{brand}}…',
        },
        'welcome-new': {
          title: '欢迎，{{name}}。账号已经开好，想先做什么？',
          description: '以后用{{provider}}登录就能直接进来。',
        },
        linked: {
          title: '关联好了。以后用{{provider}}或密码，进的都是这个账号。',
          description: '之后可以在「账户 › 登录方式」里管理或解除。',
        },
        'first-visit': {
          title: '你好，{{name}}。这个{{provider}}账号是第一次来 {{brand}}。',
          description:
            '以前用邮箱注册过的话，可以把两者关联起来，以后{{provider}}和密码进的是同一个账号。',
        },
        pending: {
          title: '开通申请已提交，正在等管理员审批。',
          description:
            '管理员批准后，再用{{provider}}登录就能直接进来，不用重新申请。',
        },
        closed: {
          title:
            '这个{{provider}}账号还没有 {{brand}} 账号，这里暂时不开放新注册。',
          description: '已有账号可以关联；没有的话，把申请信息发给管理员。',
        },
        rejected: {
          title: '管理员没有通过这个{{provider}}账号的开通申请。',
          description: '已有账号可以关联；如有疑问，把申请信息发给管理员。',
        },
        'not-in-scope': {
          title: '{{provider}}提示你还不在这个应用的可用范围里。',
          description: '管理员在{{provider}}管理后台把你加进去后，再试一次就行。',
        },
        'tenant-not-allowed': {
          title:
            '你的{{provider}}身份没问题，但你所在的组织不在这里允许登录的范围内。',
          description: '把下面的信息发给管理员就能加上。',
        },
        denied: {
          title:
            '没问题，你在{{provider}}里取消了授权，没有任何信息被共享。换个方式继续？',
          description:
            '{{brand}} 只读取你的姓名、头像和{{provider}}账号标识，用来确认你是谁。',
        },
        expired: {
          title:
            '这次登录请求过期了，可能停留太久，或在别的标签页已经登录。',
          description: '重新开始一次就好。',
        },
        'account-disabled': {
          title: '这个账号已被停用。',
          description: '请管理员恢复后再登录。',
        },
        'provider-account-unavailable': {
          title: '{{provider}}说这个账号目前不可用。',
          description: '可能已被停用或离开了组织，确认后再试一次。',
        },
        'identity-in-use': {
          title: '这个{{provider}}账号已经关联了另一个 {{brand}} 账号。',
          description: '先在那个账号里解除关联，或换一个{{provider}}账号。',
        },
        'already-linked': {
          title: '你的账号已经关联了一个{{provider}}账号。',
          description: '要换成别的账号，先在「登录方式」里解除当前的关联。',
        },
        'invalid-credentials': {
          title: '邮箱或密码不对。',
          description: '用那个账号的邮箱和密码再试一次。',
        },
        unavailable: {
          title: '暂时连不上{{provider}}或登录服务。',
          description: '稍后再试一次。',
        },
        disabled: {
          title: '{{provider}}登录已经关闭。',
          description: '改用其他方式登录，或联系管理员。',
        },
        misconfigured: {
          title: '{{provider}}登录的配置有问题。',
          description: '请管理员检查{{provider}}登录设置。',
        },
        'link-required': {
          title: '你的组织只允许已有账号登录 {{brand}}。',
          description:
            '用那个账号的邮箱和密码关联一次，以后{{provider}}直接进来；还没有账号的话，把申请信息发给管理员。',
        },
        'not-provisioned': {
          title: '你的组织还没有为你开通 {{brand}}。',
          description: '把下面的信息发给管理员，开通后再用{{provider}}登录。',
        },
        'not-a-member': {
          title: '你的 {{brand}} 账号还不是这个组织的成员。',
          description: '把下面的信息发给管理员，加入组织后再用{{provider}}登录。',
        },
        'directory-inactive': {
          title: '{{provider}}通讯录显示你目前不在职或账号已冻结。',
          description: '在组织里恢复后才能登录；有疑问请联系管理员。',
        },
        'identity-conflict': {
          title: '这个{{provider}}账号在你的组织里对应着另一个 {{brand}} 账号。',
          description: '为了不混用两个账号，这次没有登录。请管理员核对关联关系。',
        },
        'enterprise-unavailable': {
          title: '你的组织的{{provider}}连接暂时不可用。',
          description: '需要管理员检查企业连接；修好之前请改用其他方式登录。',
        },
      },
      actions: {
        'create-account': '创建新账号',
        'request-access': '申请开通',
        'link-account': '已有账号，关联它',
        'retry-feishu': '重新用{{provider}}继续',
        'use-email': '改用邮箱',
        'back-to-sign-in': '返回登录页',
        'copy-request': '复制申请信息',
        copied: '已复制',
        continue: '继续',
        'ask-question': '问一个问题',
        'upload-document': '上传第一份文档',
        'back-to-settings': '返回登录方式',
      },
      info: {
        applicant: '申请人',
        organization: '{{provider}}组织',
        awaiting: '等待管理员审批',
      },
      copy: {
        request:
          '申请开通 {{brand}} 账号\n{{provider}}账号：{{name}}\n{{provider}}组织：{{org}}',
        scope: '请把我加入登录 {{brand}} 所用{{provider}}应用的可用范围。',
      },
      link: {
        title: '关联已有账号',
        description: '输入那个账号的邮箱和密码。验证一次，以后两种方式都能登录。',
        email: '原账号邮箱',
        password: '原账号密码',
        submit: '验证并关联',
        cancel: '返回',
        note: '{{brand}} 不会凭邮箱自动关联账号，需要你确认这一次。',
        wrong: '邮箱或密码不对。',
        attemptsLeft_other: '还能再试 {{count}} 次。',
      },
      inClient: {
        signingIn: '正在以{{provider}}身份登录…',
        signingInHint:
          '在{{provider}}里打开无需输入密码；第一次使用时，{{provider}}会请你确认授权。',
        declinedTitle: '没能自动登录。',
        declinedDescription:
          '你可能在{{provider}}弹窗里取消了授权，或者{{provider}}版本过旧。换一种方式继续？',
        noAnswerTitle: '{{provider}}没有回应。',
        noAnswerDescription:
          '等了一分钟，没有收到{{provider}}的授权结果。如果授权弹窗还开着，先关掉它，再换一种方式继续。',
        authorize: '在{{provider}}中授权登录',
        useEmail: '输入邮箱登录',
        details: '技术详情',
        errno: '错误码：{{errno}}',
        noErrno: '没有错误码',
        reason: '原因：{{reason}}',
      },
    },
    register: {
      title: '创建您的账户',
      description: '三步完成工作区账户设置。',
      stepOf: '第 {{current}} 步，共 {{total}} 步',
      percentComplete: '已完成 {{percent}}%',
      steps: {
        personal: {
          title: '个人信息',
          description: '您的称呼和用于登录的邮箱',
        },
        account: {
          title: '账户安全',
          description: '为账户设置密码',
        },
        work: {
          title: '工作信息',
          description: '选填，用于个性化您的工作区',
        },
      },
      nickname: '昵称',
      nicknamePlaceholder: '请输入您的昵称',
      passwordPlaceholder: '设置一个密码',
      passwordHint: '至少 4 位字符',
      confirmPassword: '确认密码',
      confirmPasswordPlaceholder: '再次输入密码',
      company: '公司（选填）',
      companyPlaceholder: '您的公司名称',
      role: '职位（选填）',
      rolePlaceholder: '您的职位名称',
      previous: '上一步',
      next: '下一步',
      submit: '创建账户',
      submitting: '创建中...',
      haveAccount: '已有账户？',
      signIn: '立即登录',
      failed: '账号创建失败，请检查填写的信息后重试。',
    },
  },
} as const

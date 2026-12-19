export const workflowMessages = {
  allowAnonymous: '允许匿名请求',
  anonymousWarning:
    '开启后，任何知道此网址的人都可以运行工作流。保持关闭可拦截未经身份验证的请求。',
  sqlHostLimit: '数据库主机必须解析到公网地址。无法连接本机或内网。',
  webhookRejected:
    '测试请求被拒绝，请检查所有权、身份验证和已保存的 Webhook 配置。',
  httpLimits:
    '请使用公网 HTTP 或 HTTPS 地址。请求不会跟随重定向。使用代理时，目标必须是公网 IP，代理地址不能包含路径或登录信息。',
  thinkingPolicy: {
    label: '思考模式',
    enabled: '开启',
    disabled: '关闭',
    default: '系统默认',
    description:
      '适用于支持思考模式的通义千问、Kimi 和 GLM 模型。Qwen 3 默认关闭思考。',
  },
  fileChunks: {
    label: '文件分块',
    description:
      '将上传文件切分为文本片段，供后续节点使用，文件不会加入知识库。',
    method: '文档类型',
    uploads: '本轮上传文件',
    inputs: '来源文件',
    required: '请选择文件变量。',
    language: '文档语言',
    english: '英文',
    chinese: '中文',
    from_page: '起始页',
    to_page: '结束页',
    last: '文件末尾',
    invalid: '结束页不能早于起始页。',
    parsers: {
      naive: '通用',
      paper: '论文',
      book: '书籍',
      presentation: '演示文稿',
      manual: '手册',
      laws: '法律条文',
      qa: '问答',
      table: '表格',
      resume: '简历',
      picture: '图片',
      one: '全文',
      audio: '音频',
      email: '邮件',
      tag: '标签',
    },
  },
  sharedTools: {
    label: '工具调用',
    empty: '暂无工具记录，运行轨迹可能已过期。',
    failed: '无法加载工具记录。',
    denied: '此链接没有查看工具记录的权限。',
  },
}

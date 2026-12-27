export const memorySourceMessages = {
  jobSources: '查看这些对话的提交信息',
  attributionBoundary:
    '系统只核实了提交者的账号。角色、时间和内容由提交者填写，没有核实。',
  segmentCount: '段数：{{count}}',
  format: '格式',
  structured: '按角色分段',
  legacy: '旧格式，未分段',
  submitter: '提交者',
  authenticatedSubmission: '已登录的账号',
  submitterUnknown: '没有记录',
  receivedAt: '收到时间',
  eventTime: '对话发生的时间',
  callerDeclared: '由提交者填写',
  unknown: '未知',
  referenceTime: '分析时使用的时间',
  humanBoundary:
    '人工核验是针对当前条目及其来源版本的独立判断。提交身份经过认证，不代表已经完成这种判断。',
  rolesDeclared:
    '下列角色由客户端声明。“工具”标签不证明工具实际执行或验证了正文。',
  segment: '第 {{count}} 段',
  roles: {
    user: '用户',
    assistant: '助手',
    tool: '工具',
    unknown: '未知角色',
  },
  legacyBoundary:
    '这条旧记录没有结构化角色回执，不会将正文中的标签解析为可信说话者。',
  inspect: '查看提交信息',
  idle: '点击后才会读取，不会调用模型，也不会改动记忆。',
  changed: '这段对话有变化或已不可用，请刷新后再看。',
  failed: '暂时读取不到提交信息，请刷新后重试。',
  digest: '提交记录校验值',
  close: '收起提交信息',
}

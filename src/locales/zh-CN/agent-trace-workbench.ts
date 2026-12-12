export const traceWorkbenchMessages = {
  notRecorded: '未记录',
  runStatus: {
    running: '运行中',
    success: '成功',
    error: '失败',
    partial: '部分可用',
    missing: '不可用',
  },
  spanStatus: {
    running: '运行中',
    success: '成功',
    error: '失败',
    unknown: '未知',
  },
  spanKind: {
    node: '节点',
    llm: 'LLM',
    tool: '工具',
    retrieval: '检索',
    control: '流程控制',
    data: '数据',
    webhook: 'Webhook',
    system: '系统',
  },
  emptyState: {
    noMessageId: {
      title: '缺少消息 ID',
      description: '没有消息 ID，无法查询这次运行的执行记录。',
    },
    redisEvicted: {
      title: '暂无执行记录',
      description: '记录可能已过期，或本次运行未保存执行记录。',
    },
    backendEmpty: {
      title: '没有可用的步骤',
      description: '这次运行没有返回执行步骤。',
    },
    queryError: {
      title: '无法加载执行记录',
      description: '请刷新执行记录。如果问题持续，请稍后重试。',
    },
    loading: {
      title: '正在加载执行记录',
      description: '正在读取会话和执行步骤。',
    },
  },
  header: {
    spanCount_one: '{{count}} 个步骤',
    spanCount_other: '{{count}} 个步骤',
    toolCount_one: '{{count}} 次工具调用',
    toolCount_other: '{{count}} 次工具调用',
  },
  tabs: {
    payload: '输入',
    context: '上下文',
    output: '输出',
    raw: 'JSON',
    errors: '错误',
  },
  spanTree: {
    title: '执行链路',
    waterfall: '耗时瀑布',
    latency: '耗时',
  },
  spanRow: {
    view: '查看节点 {{name}}',
    durationShare: '耗时占比 {{percent}}%',
  },
  spanDetail: {
    empty: '请选择一个节点。',
    kind: '类型 {{kind}}',
    duration: '耗时 {{duration}}',
    id: 'ID',
    component: '组件',
    parent: '父节点',
    message: '消息',
  },
  errorPanel: {
    empty: '当前节点未记录错误',
    emptyHint: '如果回答不符合预期，可核对输入和原始 JSON。',
    spanError: '节点错误',
  },
  insight: {
    keyFields: '关键字段',
    empty: '没有记录可供查看的提示词、查询或上下文。',
    contextSource: '上下文源码',
    contextEmpty: '未记录上下文',
  },
  io: {
    input: '输入',
    inputEmpty: '未记录输入',
    output: '输出',
    outputEmpty: '未记录输出',
  },
  raw: {
    currentSpan: '当前节点',
    run: '本次运行',
  },
  jsonViewer: {
    notProvided: '接口未提供',
    collapsedLines_one: '... 已折叠 {{count}} 行 ...',
    collapsedLines_other: '... 已折叠 {{count}} 行 ...',
    expand: '展开{{title}}',
    collapse: '折叠{{title}}',
    copy: '复制{{title}}',
  },
  debug: {
    title: '脱敏调试包',
    hint: '仅用于排查，敏感字段会在复制前脱敏。',
    copy: '复制调试包',
    copied: 'Debug bundle 已复制',
  },
}

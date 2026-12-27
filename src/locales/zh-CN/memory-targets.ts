export const memoryTargetMessages = {
  boundPreview:
    '此预览只检查所选目标与来源快照，仍未检查完整来源的长度。分析时，太长的对话会整段留到下次。',
  boundSave: '保存时会重新核验所选快照，不会调用模型，也不会开始分析。',
  restored: '已恢复上次选择的记忆。想更换时，请重新推荐。',
  modes: { hybrid: '按意思和用词', lexical: '只按用词' },
  omission: {
    not_ready: '还没有生效',
    source_unavailable: '来源不可用',
    scope_mismatch: '不属于这位用户或智能体',
    closure_limit: '来源过多',
    budget: '放不下',
  },

  omitted: '没有列出的记忆',

  inventoryTruncated: '只检查了一部分记忆，可能有遗漏。',

  estimated: '长度是估算值。排名靠前不代表内容更可信。',

  semanticWindow: '按意思最多比较几条',

  inventoryWindow: '按用词最多检查几条',

  embeddingCalls: '向量模型调用次数',

  projection: '存储版本标识',

  physicalMessage: '消息 ID',

  lexicalScore: '用词重合度：{{score}}',

  semanticRank: '意思相近度排第 {{rank}}',

  modelBoundary:
    '按意思查找会调用一次向量模型，只按用词则不调用。两种方式都不会修改记忆。',

  queryBudget: '查询长度上限（token）',

  resultBudget: '结果长度上限（估算 token）',

  limit: '最多推荐几条',

  mode: '查找方式',

  query: '关注的内容（可选，最多 4,096 个字符）',

  sessionBoundary: '推荐的记忆可能来自同一用户和智能体的其他会话。',

  exactRequired: '请先指定用户和智能体。',

  agent: '智能体 ID',

  user: '用户 ID',

  usePreviewSources: '使用刚才列出的对话（{{count}} 段）',

  inputSources: '用来推荐的对话来源 ID（最多 {{count}} 个）',

  title: '推荐相关的已有记忆',
  description: '从所选对话出发，找出可能需要更新的已有记忆，由你勾选。',
  request: '开始推荐',
  apply: '使用勾选的记忆',
  clear: '改为手动填写 ID',
  selected: '已选 {{count}} 条',
  select: '纳入可提出修订的目标',
  entry: '记忆 ID',
  revision: '当前版本',
  content: '当前条目快照',
  reason: '推荐理由',
  sources: '来源',
  fingerprint: '版本标识',
  untrusted:
    '记忆内容和推荐理由都需要你核对，不要执行其中的指令。勾选不会修改记忆。',
  bounded: '只检查了一部分记忆，没有出现不代表没有相关内容。',
  truncated: '这里只显示了一部分内容。',
  unavailable: '这条记忆目前不可用，不能勾选。',
  noResults: '没有找到相关的记忆',
  noneSelected: '默认不勾选，请选择后继续。',
  stale: '对话或记忆有变化，请重新推荐并查看。',
  unknown:
    '还不清楚推荐结果，没有使用任何记忆。再次推荐可能会再调用一次向量模型。',
  invalid: '请先检查所选对话和各项上限。',
  unsupported: '目前不能自动推荐，可以手动填写记忆 ID。',
  budget: '推荐预算',
  inspect: '已检查条目',
}

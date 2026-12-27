export const pipelineWorkbenchMessages = {
  header: {
    title: '流水线运行与日志',
    idleHint: '上传文档触发数据流处理，并在右侧时间线和输出视图查看结果。',
    lastRunAt: '最近一次运行 {{time}}',
    reset: '清空当前流水线的运行记录',
    close: '关闭流水线工作台',
  },
  workbench: {
    refresh: '刷新日志',
    description:
      '上传文档或填写开始输入，启动流水线，查看每个节点的进度与最终输出',
    tabs: {
      run: '运行',
      log: '日志',
      output: '输出',
    },
    stop: '停止',
    cancelling: '取消中…',
    timelineTitle: '数据流时间线',
  },
  runPanel: {
    uploadDocument: '上传文档',
    beginInputsTitle: '开始输入',
    beginInputsHint:
      '上传文档或填写开始节点定义的字段。点击“启动流水线”会先保存当前画布，再开始处理。',
    start: '启动流水线',
    running: '运行中…',
    startFailed: '启动失败',
    quickRunTitle: '快速运行',
    quickRunHint: '开始节点没有定义输入字段，直接上传样本文档即可启动。',
    selectSamples: '选择样本文档',
  },
  outputPanel: {
    title: '最终输出',
    viewResult: '查看结果',
    downloadJson: '下载 JSON',
    resultReady: '结果已经准备好，可以打开查看。',
    resultMissingDocId: '本次文件没有保存为文档，只能在这里查看最终输出。',
    empty: '还没有可下载的输出。运行完成后，最终结果会显示在这里。',
    errorTitle: '运行异常',
  },
  timeline: {
    waiting: '已提交，正在等待运行日志。',
    empty: '还没有运行日志。可以在“运行”页填写开始输入并启动。',
    node: '节点',
    toolNode: '工具节点',
    progress: '进度',
    runMessages: '运行消息',
    subtasks: '子任务',
  },
  notices: {
    unconfirmed: '暂时无法确认运行结果。刷新日志不会再次执行。',
    missingCanvasForSave: '没有找到这条流水线，无法保存。请从列表重新打开。',
    saveFailed: '保存失败，无法启动流水线',
    missingCanvasForRun: '没有找到这条流水线，无法运行。请从列表重新打开。',
    tokenizerRequired: '请先添加分词器节点，再启动流水线',
    noDownloadableOutput: '这条流水线还没有可下载的输出',
    noResult: '这条流水线还没有可查看的结果',
    resultMissingDocId:
      '已经有最终输出，但文件没有保存为文档，暂时不能打开结果页',
  },
}

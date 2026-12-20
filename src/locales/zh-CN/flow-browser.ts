export const browserMessages = {
  browserUploadFiles: '上传文件',
  browserRequiredModel: '请选择模型。',
  browserUploadedFile: '已上传文件引用',
  browser: '浏览器',
  browserDescription:
    '请选择支持严格工具调用的模型。OpenAI 使用 Responses API，其他服务商需兼容 OpenAI Chat Completions。模型通过无障碍快照操作浏览器，可上传已授权文件并保存下载结果。',
  maxSteps: '最大步数',
  headless: '无头模式',
  enableDefaultExtensions: '启用受管扩展',
  enableDefaultExtensionsTip:
    '仅加载管理员已配置的 Chromium 扩展。服务器未配置扩展时，请关闭此项。',
  chromiumSandbox: 'Chromium 沙箱',
  chromiumSandboxTip:
    '普通宿主机建议启用 Chromium 沙箱；以 root 运行的容器可能需要关闭。',
  persistSession: '持久化浏览器会话',
  persistSessionTip: '复用当前用户、Agent 和浏览器节点的会话，避免重复登录。',
  uploadSources: '上传来源',
  uploadSourcesTip:
    '添加文件 ID、HTTP(S) 网址或引用已上传文件的变量。本次运行的附件使用 {sys.file_refs}；{sys.files} 是解析后的内容。每行一个来源。',
  addUploadSource: '添加上传来源',
  removeUploadSource: '移除上传来源 {{index}}',
  uploadSourceLabel: '上传来源 {{index}}',
  uploadSourcePlaceholder:
    '文件 ID、https://example.com/file.pdf 或 {CodeExec:files@result}',
  browserInvalidNumber: '请输入允许范围内的有效数字。',
  browserRequiredPrompt: '请输入浏览器任务提示词。',
}

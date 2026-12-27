export default {
  datasource: {
    connectorFields: {
      apiToken: 'API 令牌',
      awsAccessKeyId: 'AWS 访问密钥 ID',
      awsRegion: 'AWS 区域',
      awsSecretAccessKey: 'AWS 秘密访问密钥',
      accessKey: '访问密钥',
      accessToken: '访问令牌',
      addressingStyle: '寻址方式',
      articles: '文章',
      baseId: 'Airtable 基础库 ID',
      batchSize: '每批文档数',
      bitbucketApiToken: 'Bitbucket API 令牌',
      bucketName: '存储桶名称',
      channels: '频道',
      confluenceAccessToken: 'Confluence 访问令牌',
      confluenceUsername: 'Confluence 用户名',
      content: '同步内容',
      discordBotToken: 'Discord 机器人令牌',
      endpointUrl: '端点地址',
      gcsAccessKeyId: 'GCS 访问密钥 ID',
      gcsSecretAccessKey: 'GCS 秘密访问密钥',
      githubAccessToken: 'GitHub 访问令牌',
      gitlabPersonalToken: 'GitLab 个人访问令牌',
      gitlabUrl: 'GitLab 地址',
      iamRoleArn: 'IAM 角色 ARN',
      includeCodeFiles: '包含代码文件',
      includeIssues: '包含议题',
      includeMergeRequests: '包含合并请求',
      includePullRequests: '包含拉取请求',
      mailboxes: '邮件文件夹',
      moodleUrl: 'Moodle 地址',
      myDriveEmails: '“我的云端硬盘”账号邮箱',
      notionToken: 'Notion 集成令牌',
      ociAccessKeyId: 'OCI 访问密钥 ID',
      ociNamespace: 'OCI 命名空间',
      ociRegion: 'OCI 区域',
      ociSecretAccessKey: 'OCI 秘密访问密钥',
      pageId: '页面 ID',
      pathStyle: '路径式',
      pollRange: '轮询范围',
      prefix: '前缀',
      primaryAdminEmail: '主管理员邮箱',
      projectIds: '项目 ID',
      projectName: '项目名称',
      projectOwner: '项目所有者',
      projects: '项目',
      r2AccessKeyId: 'R2 访问密钥 ID',
      r2AccountId: 'R2 账户 ID',
      r2SecretAccessKey: 'R2 秘密访问密钥',
      remotePath: '远程路径',
      repositoryName: '仓库名称',
      repositoryOwner: '仓库所有者',
      repositorySlugs: '仓库标识',
      rootPageId: '根页面 ID',
      serverIds: '服务器 ID',
      sharedFolderUrls: '共享文件夹链接',
      spaceKey: '空间标识',
      tableNameOrId: '数据表名称或 ID',
      teamId: '团队 ID',
      tickets: '工单',
      virtualHostedStyle: '虚拟主机式',
      webdavServerUrl: 'WebDAV 服务器地址',
      wikiBaseUrl: 'Wiki 基础地址',
      workspace: '工作区',
      workspaceId: '工作区 ID',
      zendeskDomain: 'Zendesk 域名',
      zendeskEmail: 'Zendesk 邮箱',
      zendeskToken: 'Zendesk 令牌',
    },
    google: {
      label: 'Google 凭据',
      upload: '选择 JSON 文件',
      paste: '粘贴 JSON',
      hint: '选择一个 Google OAuth 网页客户端或已授权的令牌文件，大小不超过 64 KB。',
      invalid:
        '请使用 Google OAuth 网页客户端配置，或包含客户端 ID、客户端密钥和刷新令牌的授权文件。',
      single: '请选择一个不超过 64 KB 的 JSON 文件。',
      blocked: '请允许此页面打开弹窗，然后重试。',
      saved: '已提供凭据',
      replace: '更换凭据',
      reading: '正在读取文件…',
    },
    box: {
      blocked: '请允许此页面打开弹窗后重试。',
      clientId: 'Box 客户端 ID',
      secret: 'Box 客户端密钥',
      manual: '粘贴令牌 JSON',
      change: '更换账号',
      saved: '重新授权前会继续使用已保存的账号。',
      folder: '文件夹 ID',
      invalid: '请输入有效的 Box 令牌 JSON，或通过浏览器授权账号。',
    },
    bigQuery: {
      description:
        '从 BigQuery 表或 GoogleSQL 查询同步数据行，查询可能产生费用。',
      project: '计费项目 ID',
      key: '服务账号 JSON',
      paste: '粘贴完整的服务账号密钥',
      keyError:
        '请输入包含客户端邮箱、私钥和 Google 令牌端点的有效服务账号 JSON。',
      saved: '留空沿用已保存的密钥',
      mode: '数据来源',
      table: '数据表',
      dataset: '数据集 ID',
      tableId: '表 ID',
      contentTip: '用英文逗号分隔列名，这些列的文本会合并为文档正文。',
      columnsError: '请输入列名，多个列名用英文逗号分隔。',
      location: '作业区域',
      maximum_bytes_billed: '单次查询计费上限（字节）',
      budgetTip: 'BigQuery 会拒绝超过上限的查询，默认上限为 1 GiB。',
      advanced: '配置元数据、增量同步和作业选项',
      idTip: '使用稳定且唯一的列作为文档 ID，留空则对正文计算哈希。',
      timeTip: '指定日期、时间戳或数值列，仅同步较新的数据行。',
      job_timeout_ms: '作业超时（毫秒）',
      page_size: '每页结果行数',
      batch_size: '每批同步文档数',
      positive: '请输入正整数。',
      advancedError:
        '请展开作业选项，将超时时间、每页行数和批次大小设为正整数。',
      cache: '复用查询缓存',
      testFailed: '请检查已保存的凭据、数据表或查询、列名和计费上限。',
    },
    mssqlDescription: '使用只读 SELECT 账号连接 Microsoft SQL Server。',
    mssqlQueryTip:
      '请输入一条 SELECT 查询，支持 Markdown SQL 代码块和带 schema 的表名。WHERE、TOP、ORDER BY 和分页保留原有范围。',
    mssqlContentColumnsTip: '作为文档内容的列。留空使用全部列。',
    mssqlMetadataColumnsTip: '附加为文档元数据的列。',
    mssqlIdColumnTip: '用作文档 ID 的稳定唯一列。',
    mssqlTimestampColumnTip:
      '增量同步使用的日期时间列。SQL Server 的 timestamp/rowversion 列不是日期时间值。',
    invalidDatabasePort: '请输入 1 到 65535 之间的整数端口。',

    salesforce: {
      name: 'Salesforce',
      description:
        '通过 SOQL 同步 Salesforce 组织中的 CRM 记录。保存仅校验配置，不连接 Salesforce。',
      instance_url: '组织地址',
      instance_urlTip:
        '规范的 HTTPS Salesforce 组织源地址，不含末尾斜杠、凭据、端口、路径、查询参数或片段。',
      client_id: '客户端 ID',
      client_idTip:
        '已启用 Client Credentials Flow 且包含 api 权限的 Connected App 的 Consumer Key。',
      client_secret: '客户端密钥',
      client_secretTip:
        '用于客户端凭据认证的 Connected App 的 Consumer Secret。',
      objectScope: '对象范围',
      objectScopeTip:
        '默认对象为 Account、Contact、Opportunity、Case 和 Knowledge__kav。仅默认范围允许缺少 Knowledge。选择无对象则不进行同步。',
      defaultScope: '默认对象',
      noneScope: '无对象',
      selectedScope: '指定对象',
      objects: '对象 API 名称',
      objectsTip:
        '以逗号分隔的 SObject API 名称。所有明确指定的对象都必须在组织中可用。',
      apiVersion: 'API 版本',
      apiVersionTip: '使用组织支持的 REST API 版本，留空使用 v59.0。',
      batchSize: '文档批次大小',
      batchSizeTip: '1 至 1000 的整数，留空使用 100。',
      instanceUrlInvalid:
        '请输入规范的 HTTPS Salesforce 组织源地址，例如 https://your-domain.my.salesforce.com。',
      objectsInvalid:
        '请输入以逗号分隔的 SObject API 名称，仅允许字母、数字和下划线，且以字母开头。',
      apiVersionInvalid: '请输入 v59.0 等格式的 API 版本。',
      batchSizeInvalid: '请输入 1 至 1000 的整数。',
    },
    azureBlob: {
      name: 'Azure Blob 存储',
      description: '同步 Azure Blob 容器，通过 ETag 识别文件变更。',
      authMode: '认证方式',
      authModeTip: '选择一种凭据方式。保存仅校验配置，不连接 Azure。',
      account_keyMode: '账户密钥',
      connection_stringMode: '连接字符串',
      sas_tokenMode: 'SAS 令牌',
      account_name: '存储账户名称',
      account_nameTip: '账户密钥认证所使用的 Azure 存储账户。',
      account_key: '账户密钥',
      account_keyTip: '存储账户访问密钥，仅在账户密钥认证时发送。',
      connection_string: '连接字符串',
      connection_stringTip: '所选账户的 HTTPS Azure 存储连接字符串。',
      container_name: '容器名称',
      container_nameTip: '账户密钥或连接字符串认证时要同步的容器。',
      container_url: '容器 URL',
      container_urlTip:
        'Azure 公有云、中国区或政府云的 HTTPS Blob 容器地址。SAS 令牌请单独填写，不支持自定义端点。',
      sas_token: 'SAS 令牌',
      sas_tokenTip: '该容器的 SAS 查询字符串，可带或不带开头的问号。',
      prefix: 'Blob 名称前缀（可选）',
      prefixTip:
        '区分大小写，按原样匹配。目录请填写 docs/；docs 也会匹配 docs2。留空同步整个容器。',
      batchSize: '文档批次大小',
      batchSizeTip: '1 到 1000 的整数，留空使用默认值 2。',
      allowImages: '包含图片文件',
      batchSizeInvalid: '请输入 1 到 1000 的整数。',
      containerUrlInvalid:
        '请输入 HTTPS Azure Blob 容器地址，不含凭据、端口、查询参数或片段。',
      authModeInvalid: '请选择认证方式。',
      invalidConfig: '请检查 Azure Blob 配置和当前认证凭据。',
    },
    microsoft: {
      outlookTestFailed:
        '连接测试失败，请检查已保存的邮箱列表、文件夹和 Mail.Read 应用权限。',
      outlookDescription:
        '通过 Microsoft Graph 同步显式选择的 Outlook 邮箱邮件。',
      outlookPermissions:
        '需要 Mail.Read 应用权限，并获得管理员同意。读取邮件正文，不下载附件文件。',
      userIds: '邮箱用户 ID',
      userIdsPlaceholder: '输入用户 ID 或邮箱后按回车',
      userIdsTip:
        '仅同步这些邮箱。空列表不执行同步，也无法通过连接测试。不自动发现整个租户的邮箱。',
      userIdsInvalid: '请输入唯一、非空且无首尾空格的邮箱用户 ID 或邮箱。',
      mailFolder: '邮件文件夹',
      mailFolderTip:
        '一个文件夹 ID 或通用名称（如 inbox），应用于所有选定邮箱。',
      mailFolderInvalid: '请输入文件夹 ID 或通用名称。',

      teamsDescription:
        '通过 Microsoft Graph 同步 Microsoft Teams 频道帖子及回复。',
      onedriveDescription:
        '通过 Microsoft Graph 同步明确指定的 OneDrive 云盘文件。',
      tenant_id: '租户 ID',
      client_id: '客户端 ID',
      client_secret: '客户端密钥',
      teamsPermissions:
        '需要 Team.ReadBasic.All 和 ChannelMessage.Read.All 应用权限，并获得管理员同意。',
      onedrivePermissions: '需要 Files.Read.All 应用权限，并获得管理员同意。',
      driveIds: '云盘 ID',
      driveIdsPlaceholder: '输入云盘 ID 后按回车',
      driveIdsTip:
        '只同步列表中的云盘；空列表不会同步任何云盘。请从 Microsoft Graph 的用户、组或站点查询云盘 ID。',
      driveIdsInvalid: '请输入不重复且非空的云盘 ID。',
      folderPath: '文件夹路径（可选）',
      folderPathTip:
        '限制为各指定云盘中的子文件夹；留空则同步指定云盘全部文件。',
      folderPathInvalid: '文件夹路径不能包含父目录片段（..）。',
      batchSize: '文档批次大小',
      batchSizeInvalid: '请输入正整数。',
    },

    sharepoint: {
      description: '通过 Microsoft Graph 同步 SharePoint 文档库。',
      siteUrl: '站点 URL',
      siteUrlTip:
        '完整站点 URL，例如 https://contoso.sharepoint.com/sites/MySite。需要管理员同意的 Sites.Read.All 和 Files.Read.All 应用权限。',
      tenantId: '租户 ID',
      clientId: '客户端 ID',
      clientSecret: '客户端密钥',
    },
    slack: {
      description: '同步 Slack 频道消息和讨论串。',
      botToken: '机器人令牌',
      botTokenTip:
        '令牌需有选定频道的访问权限，以及 channels:read、channels:history、users:read 权限；私有频道还需 groups:read 和 groups:history。读取讨论串回复需要支持该频道类型回复读取的令牌。',
      channelScope: '频道范围',
      allChannels: '所有可访问频道',
      selectedChannels: '选定频道',
      noChannels: '不选择频道',
      channels: '频道',
      channelsPlaceholder: '输入频道名称后按回车',
      channelsTip:
        '精确频道名称，可带 # 前缀。同步全部请选“所有可访问频道”；空选定列表不会同步任何频道。',
      useRegex: '使用正则表达式匹配频道名称',
    },
    stop: '停止',
    refreshMinutes: '同步间隔（分钟）',
    pruneMinutes: '核对源端删除的间隔（分钟，0 为不核对）',
    timeoutSeconds: '单次同步最长时间（秒）',
    scheduleInteger: '请输入不小于 {{minimum}} 的整数。',
    logTask: '任务',
    logStartedAt: '开始时间',
    taskSync: '同步',
    taskPrune: '清理',
    pruneInProgress: '正在清理源端已删除的文档',
    pruneCompleted: '已删除 {{removed}} 篇文档 · {{errors}} 个错误',
    readyToRun: '即将开始',

    restApi: {
      nextCursorField: '下一游标字段',
      nextCursorFieldTip: '下一游标 JSONPath 留空时使用的顶层字段。',
      hasNextPagePath: '是否有下一页 JSONPath',
      hasNextPagePathTip:
        '可选的 JSONPath，结果必须为布尔值。为 true 时，即使当前页为空也继续分页。',
      batchSize: '文档批大小',
      fieldTypeHints: '字段类型提示（JSON）',
      fieldTypeHintsTip: '将字段路径映射为 string、number 或 date。',
      fieldDefaults: '字段默认值（JSON）',
      contentTemplate: '内容模板',
      contentTemplateTip: '可选的 {field} 模板，嵌套字段名中的点替换为下划线。',
      name: 'REST API',
      description: '从 HTTP API 同步文档，可配置认证、字段映射和分页。',
      url: '基础 URL',
      method: 'HTTP 方法',
      queryParams: '查询参数',
      queryParamsTip:
        '填写 JSON 对象或每行一个 key=value。也支持 URL 中的查询参数。',
      itemsPath: '条目 JSONPath',
      itemsPathTip:
        '指向条目数组的 JSONPath，例如 $.data.items。留空时自动识别顶层数组。',
      idField: 'ID 字段',
      idFieldTip: '用作稳定条目 ID 的字段路径。留空时使用内容哈希。',
      authType: '认证方式',
      none: '无',
      api_key_header: 'API 密钥请求头',
      bearer: 'Bearer 令牌',
      basic: '用户名和密码',
      headerName: 'API 密钥请求头名称',
      apiKey: 'API 密钥',
      bearerToken: 'Bearer 令牌',
      username: '用户名',
      password: '密码',
      contentFields: '内容字段',
      contentFieldsTip:
        '以逗号分隔的字段路径，合并为文档内容，例如 title,body 或 comments[*].text。',
      contentFieldsRequired: '请至少填写一个内容字段。',
      metadataFields: '元数据字段',
      metadataFieldsTip: '以逗号分隔的字段路径，保存为文档元数据。',
      paginationType: '分页方式',
      page: '页码',
      offset: '偏移量',
      cursor: '游标',
      startPage: '起始页',
      offsetParam: '偏移量参数',
      startOffset: '起始偏移量',
      cursorParam: '游标参数',
      nextCursorPath: '下一游标 JSONPath',
      nextCursorPathTip:
        '指向下一游标的 JSONPath，例如 $.pagination.next_cursor。',
      settings: '设置',
      standard: '常规',
      advanced: '高级',
      headers: '自定义请求头',
      headersTip: '填写 JSON 对象或每行一个 key=value。',
      pageParam: '页码参数',
      pageSizeParam: '每页数量参数',
      pageSize: '每页数量',
      limitParam: '数量限制参数',
      limit: '偏移分页数量限制',
      initialCursor: '初始游标',
      maxPages: '最大页数',
      requestDelay: '请求间隔（秒）',
      pollTimestampField: '轮询时间戳字段',
      pollTimestampFieldTip:
        '用于增量同步的条目时间戳字段。留空时每次同步获取全部条目。',
      requestBody: '请求体（JSON）',
      requestBodyTip: '随 POST 请求发送的 JSON 对象。留空时发送空对象。',
      objectRequired: '请填写有效的 JSON 对象。',
      keyValueRequired: '请填写 JSON 对象或每行一个 key=value。',
      urlRequired: '请填写有效的 HTTP 或 HTTPS URL。',
      integerRequired:
        '请填写非负整数，数量和限制必须大于零；最大页数和批大小不能超过 10,000。',
      delayRequired: '请填写 0 到 60 秒之间的请求间隔。',
      invalidConfig: '请检查 REST API 配置，JSON 字段必须为对象。',
      testConnection: '测试连接',
      testing: '正在测试连接…',
      testSavedConfig: '测试使用已保存的配置，修改后请先保存。',
      testSuccess: '连接成功。',
      testFailed: '连接测试失败，请检查已保存的 URL、认证和响应映射。',
    },
    dingtalkName: '钉钉 AI 表格',
    dingtalkDescription: '同步表格中所有工作表的记录。',
    dingtalkTableId: '表格 ID',
    dingtalkOperatorId: '操作者 Union ID',
    dingtalkAccessToken: '访问令牌',
    // 页面标题
    title: '数据源管理',
    description: '管理和配置外部数据源，支持多种云存储、协作平台和代码仓库。',

    // 数据源列表
    addedSources: '已添加的数据源',
    availableSources: '可用数据源',
    availableSourcesDescription: '选择一种类型，添加新的数据源',
    emptyTip: '添加后，内容会自动同步到你关联的知识库',
    emptyStart: {
      title: '连接第一个数据源',
      connect: '连接',
    },
    connectedCount_one: '{{count}} 个连接',
    connectedCount_other: '{{count}} 个连接',
    settingsNamed: '{{name}} 的设置',
    groups: {
      storage: '云存储',
      collaboration: '协作平台',
      codeRepository: '代码仓库',
      database: '数据库',
      communication: '邮件、消息及其他',
    },

    // 添加模态框
    addModalTitle: '添加 {{name}} 数据源',

    // 删除确认
    deleteConfirmTitle: '删除数据源',
    deleteNamed: '删除 {{name}}',
    addNamed: '添加 {{name}}',
    deleteConfirmMessage:
      '确定要删除数据源 "{{name}}" 吗？此操作不可撤销，关联的知识库将不再同步数据。',

    // 详情页
    configuration: '配置',
    syncLogs: '同步日志',
    syncHistory: '同步历史',
    notFound: '找不到这个数据源',
    notFoundDescription: '它可能已被删除，或者你没有访问权限。',
    backToList: '返回数据源列表',
    loadingDetail: '正在加载数据源',

    // 状态
    statusPending: '等待中',
    statusRunning: '运行中',
    statusScheduled: '已排期',
    statusCompleted: '已完成',
    statusFailed: '失败',

    // 操作
    pause: '暂停',
    resume: '恢复',
    rebuild: '重新同步',
    autoParse: '自动解析',
    unbind: '解除绑定',

    // 日志表格
    logKnowledgeBase: '知识库',
    logStatus: '状态',
    logDocsIndexed: '累计同步文档',
    logErrors: '错误数',
    logTime: '时间',
    logSummary: '结果',
    logCursor: '内容截至',
    logSummaryScheduled: '等待下一次自动同步',
    logSummaryRunning: '正在读取数据源',
    logSummaryPaused: '已停止，没有同步新内容',

    statusCancelled: '已取消',
    logFinishedAt: '结束时间',
    loadingList: '正在加载数据源',
    failedCount_one: '{{count}} 个同步失败',
    failedCount_other: '{{count}} 个同步失败',
    loadListFailed: '数据源列表没有加载出来',
    loadDetailFailed: '数据源没有加载出来',
    loadFailedDescription: '请检查网络后重试。',
    noAccess: '你没有查看数据源的权限',
    noAccessDescription: '请联系管理员开通。',
    historyError: '同步记录没有加载出来。',

    // 配置分组
    sections: {
      connection: {
        title: '连接',
        description: '数据源的地址和登录凭证。',
      },
      scope: {
        title: '同步范围',
        description: '读取哪些内容，以及如何读取。',
      },
      schedule: {
        title: '同步计划',
        description: '多久同步一次，是否跟随源端删除。',
      },
    },

    // 同步状态与操作
    sync: {
      label: '同步状态',
      now: '立即同步',
      retry: '重新同步',
      restart: '重新开始',
      restartTitle: '重新开始同步？',
      restartDescription:
        '正在进行的同步会被取消，并重新排队。已经同步的文档会保留。',
      started: '即将开始同步',
      stopped: '已停止自动同步',
      phase: {
        notStarted: '尚未开始同步',
        unlinked: '还没有关联知识库',
        first: '等待首次同步',
        running: '正在同步',
        pruning: '正在清理源端已删除的文档',
        queued: '即将开始同步',
        waiting: '自动同步正常',
        paused: '自动同步已停止',
        failed: '同步失败，自动同步已停止',
      },
      status: {
        pending: '尚未开始同步',
        running: '正在同步',
        scheduled: '自动同步已开启',
        paused: '已停止',
        completed: '已完成',
        failed: '上次同步失败',
      },
      unlinkedHint: '在知识库的设置里链接这个数据源后，会自动开始同步。',
      notStartedHint: '检查下面的配置并保存，就会开始同步。',
      openKnowledge: '打开知识库',
      startedAt: '开始于',
      lastSync: '上次同步',
      lastFailed: '上次失败',
      lastSuccess: '上次成功',
      next: '下次同步 {{time}}',
      startsIn: '{{time}}开始',
      into: '同步到',
      moreKnowledgeBases_one: '和另外 {{count}} 个',
      moreKnowledgeBases_other: '和另外 {{count}} 个',
      documents_one: '同步了 {{count}} 篇新增或更新的文档',
      documents_other: '同步了 {{count}} 篇新增或更新的文档',
      documentsSoFar_one: '已同步 {{count}} 篇',
      documentsSoFar_other: '已同步 {{count}} 篇',
      documentErrors_one: '{{count}} 篇失败',
      documentErrors_other: '{{count}} 篇失败',
      stoppedAfter_one: '停止前同步了 {{count}} 篇',
      stoppedAfter_other: '停止前同步了 {{count}} 篇',
      noChanges: '没有新内容',
      heldReason: '有未保存的更改，保存或放弃后才能操作同步。',
      technicalDetails: '技术详情',
      details: '详情',
      detailsFor: '{{name}} 的同步详情',
      fixConnection: '检查连接',
      fixScope: '检查同步范围',
      fixSchedule: '调整同步计划',
      unsaved: '有未保存的更改',
      notStartedSave: '确认配置',
      saveNote: {
        first: '保存后开始同步。',
        unlinked: '关联知识库后，会按这份配置同步。',
        running: '保存后会按新配置重新同步。',
        paused: '保存后会恢复自动同步。',
        other: '保存后会立即同步一次。',
      },
      discard: '放弃更改',
      discardTitle: '放弃未保存的更改？',
      discardDescription: '你修改的配置不会保存。',
      keepEditing: '继续编辑',
      leaveTitle: '离开这个页面？',
      leave: '离开',
    },

    // 同步失败的原因和下一步
    syncError: {
      documents: {
        reason_one: '有 {{count}} 篇文档没有同步成功',
        reason_other: '有 {{count}} 篇文档没有同步成功',
        next: '重新同步会再次处理这些文档。',
      },
      timeout: {
        reason: '同步超过了最长时间，被中止了',
        next: '重新同步会从中断处继续。内容较多时，可以调大“单次同步最长时间”。',
      },
      rateLimit: {
        reason: '数据源限制了访问频率',
        next: '过一会儿再重新同步。如果经常出现，可以调大同步间隔。',
      },
      credentials: {
        reason: '登录凭证缺失、无效或已过期',
        next: '在“连接”里更新凭证，保存后会自动重新同步。',
      },
      permission: {
        reason: '这个账号没有权限读取内容',
        next: '在数据源那边为账号授权后重新同步，或者在“连接”里换一个账号。',
      },
      notFound: {
        reason: '找不到要同步的内容，可能已被移动、改名或删除',
        next: '核对“同步范围”里的名称和路径，保存后会自动重新同步。',
      },
      network: {
        reason: '连接不上数据源',
        next: '确认地址正确、服务可以访问，然后重新同步。',
      },
      deletion: {
        reason: '核对源端已删除的文档时出错',
        next: '重新同步一次。如果仍然失败，可以先关闭“同步源端删除”。',
      },
      unknown: {
        reason: '同步时出现意外错误',
        next: '重新同步一次。如果仍然失败，请联系管理员。',
      },
    },

    // 列表卡片上的最近一次同步
    lastSync: {
      label: '上次同步',
      why: '查看原因',
      labelNamed: '上次同步：{{name}}',
      whyNamed: '查看原因：{{name}} 同步失败',
      none: '还没有完成过同步。',
      open: '查看同步记录和配置',
    },

    catalog: {
      search: '搜索数据源类型',
      found_one: '找到 {{count}} 种数据源',
      found_other: '找到 {{count}} 种数据源',
      inUse_one: '已添加 {{count}} 个',
      inUse_other: '已添加 {{count}} 个',
      noMatch: '没有找到“{{query}}”',
      noMatchHint: '如果它提供 HTTP 接口，可以用 REST API 连接。',
      clear: '清除搜索',
    },

    // 链接数据源
    dataSources: '数据源',
    manageLinkedSources:
      '自动把数据源中的文件同步过来。这里的更改立即生效，不需要保存。',
    linkDataSource: '链接数据源',
    linkDataSourceDescription:
      '选择要链接到此知识库的数据源，链接后文件将自动同步',
    confirmLink: '确认链接',
    noAvailableSources: '暂无可用的数据源',
    configureSourcesFirst: '请先在设置中配置数据源',
    linkSourcesTip: '链接数据源后，其中的文件会自动同步到知识库。',

    // OAuth 认证
    pasteOAuthTokenPlaceholder: '粘贴 OAuth Token JSON，或点击下方按钮进行授权',
    pasteBoxTokenPlaceholder:
      '{ "client_id": "...", "client_secret": "...", "redirect_uri": "..." }',
    waitingForAuth: '等待授权...',
    authenticateWithGoogle: '使用 Google 授权',
    authenticateWithGmail: '使用 Gmail 授权',
    authenticateWithBox: '使用 Box 授权',
    authSuccess: '授权成功',
    oauthError: '授权失败，请重试',
    oauthTimeout: '授权超时，请重试',
    boxCredentialsRequired: '请先填写 Client ID 和 Client Secret',

    // 认证方式
    authMethod: '认证方式',

    // 索引模式
    indexMode: '索引模式',
    indexEverything: '索引全部',
    indexSpaceOnly: '仅索引空间',
    indexPageOnly: '仅索引页面',
    indexWorkspace: '索引工作区',
    indexRepositories: '索引指定仓库',
    indexProjects: '索引指定项目',

    // S3 相关
    s3Description: '连接 Amazon S3 存储桶，同步文件到知识库',
    s3RegionTip: 'AWS 区域，如 us-east-1、ap-northeast-1',
    s3PrefixTip: '仅同步指定前缀的文件',
    s3Compatible: 'S3 兼容存储',
    otherS3Compatible: '其他 S3 兼容存储',
    s3EndpointTip: 'S3 兼容存储的端点 URL',

    // R2 相关
    r2Description: '连接 Cloudflare R2 存储桶，同步文件到知识库',

    // Google Cloud Storage 相关
    googleCloudStorageDescription: '连接 Google Cloud Storage 存储桶',

    // Oracle Cloud Storage 相关
    ociStorageDescription: '连接 Oracle Cloud Infrastructure 对象存储',

    // Dropbox 相关
    dropboxDescription: '连接 Dropbox 云存储，同步文件和文件夹',
    dropboxAccessTokenTip: '从 Dropbox 开发者控制台获取访问令牌',
    boxOAuthConfiguration: 'Box OAuth 配置',

    // Box 相关
    boxDescription: '连接 Box 云存储，同步企业文件',

    // WebDAV 相关
    webdavDescription: '连接 WebDAV 服务器，支持 NextCloud、ownCloud 等',
    webdavRemotePathTip: '要同步的远程目录路径',

    // Notion 相关
    notionDescription: '连接 Notion 工作空间，同步页面和数据库',

    // Confluence 相关
    confluenceDescription: '连接 Confluence 知识库，同步文档和空间',
    confluenceWikiBaseTip: 'Confluence 实例的 Wiki 基础 URL',
    confluenceIsCloud: '云版本',
    confluenceSpaceTip: '要索引的空间 Key',
    confluencePageIdTip: '要索引的起始页面 ID',
    confluenceTokenTip: '从 Atlassian 账户设置中获取 API Token',

    seafileDescription: '同步 SeaFile 账户、资料库或目录中的文件',
    seafileUrl: '服务器地址',
    seafileScope: '同步范围',
    seafileScope_account: '账户',
    seafileScope_library: '资料库',
    seafileScope_directory: '目录',
    seafileRepo: '资料库 ID',
    seafilePath: '目录路径',
    seafileShared: '包含共享资料库',
    seafileToken: '账户令牌',
    seafileRepoToken: '资料库令牌',
    seafileScopeTip:
      '资料库和目录范围必须填写资料库 ID；目录范围还需填写非根目录路径。',
    seafileCredentialsTip:
      '填写账户令牌，或在资料库和目录范围下填写资料库令牌。',
    zendeskDeletionLimit:
      '仅文章支持同步源端删除。工单导出缺少最近一分钟的数据，因此工单删除同步保持关闭。',
    syncDeletedFiles: '同步源端删除',
    syncDeletedFilesTip:
      '默认关闭，仅作用于后续同步，首次导入和重建不执行删除核对。成功获取源端完整清单时，会删除知识库中已不在清单内的文档；完整空清单会删除全部关联文档。清单以当前凭证和配置范围为准；缩小权限、路径或 JQL 范围也可能移除本地文档。权限或分页失败时不会根据部分结果删除。',
    notionSyncDeletedFilesTip:
      '默认关闭。Notion 删除同步需填写 Root Page Id，并完整递归遍历该根页面；工作区 Search 不支持删除同步。清单外的知识库文档会被移除，完整空清单会删除全部关联文档。清单以当前凭证和配置范围为准；缩小权限或根页面范围也可能移除本地文档。权限或分页失败时不会根据部分结果删除。',
    jiraBaseUrl: 'Jira 基础 URL',
    jiraProjectKey: '项目 Key',
    jiraJql: '自定义 JQL',
    jiraBatchSize: '批次大小',
    jiraAttachmentSize: '附件大小上限（字节）',
    jiraAttachmentSizeTip: '允许同步的单个附件大小上限。',
    jiraLabelsToSkip: '跳过的标签',
    jiraCommentBlacklist: '评论邮箱黑名单',
    jiraIncludeComments: '包含评论',
    jiraIncludeAttachments: '包含附件',
    jiraMode: '认证模式',
    jiraTokenAuthentication: 'API Token',
    jiraPasswordAuthentication: '用户名和密码',
    jiraEmail: 'Jira 用户邮箱',
    jiraToken: 'Jira API Token',
    jiraUsername: 'Jira 用户名',
    jiraPassword: 'Jira 密码',
    jiraPasswordTip: 'Jira Server 的用户名密码认证。',
    jiraScopedToken: '使用限定范围 Token',
    jiraServerCredentialsRequired: '请填写 Jira 用户名和密码。',
    jiraCloudCredentialsRequired: '请填写 Jira API Token。',

    // Jira 相关
    jiraDescription: '连接 Jira 项目，同步问题和评论',
    jiraBaseUrlTip: 'Jira 实例的基础 URL',
    jiraProjectKeyTip: '要索引的项目 Key',
    jiraJqlTip: '自定义 JQL 查询过滤问题',
    jiraBatchSizeTip: '每批次获取的问题数量',
    jiraCommentsTip: '是否索引问题评论',
    jiraAttachmentsTip: '是否索引问题附件',
    jiraEmailTip: '用于 API 认证的邮箱地址',
    jiraTokenTip: '从 Atlassian 账户设置中获取 API Token',

    // Asana 相关
    asanaDescription: '连接 Asana 项目，同步任务和评论',

    // Airtable 相关
    airtableDescription: '连接 Airtable 数据库，同步表格数据',

    // Zendesk 相关
    zendeskDescription: '连接 Zendesk 知识库，同步文章和工单',

    // GitHub 相关
    githubDescription: '连接 GitHub 仓库，同步代码、Issue 和 PR',

    // GitLab 相关
    gitlabDescription: '连接 GitLab 项目，同步代码、Issue 和 MR',

    // Bitbucket 相关
    bitbucketDescription: '连接 Bitbucket 仓库，同步代码和 PR',
    bitbucketWorkspaceTip: 'Bitbucket 工作区 ID',
    bitbucketRepoSlugsTip: '要索引的仓库 slug，用逗号分隔',
    bitbucketProjectsTip: '要索引的项目 Key，用逗号分隔',
    bitbucketAccountEmail: 'Bitbucket 账号邮箱',
    bitbucketAccountEmailTip: 'API Token 所属的 Atlassian 账号邮箱',
    bitbucketTokenTip: '指定 Bitbucket 账号的 API Token',

    // 数据库相关
    fieldHost: '主机',
    fieldPort: '端口',
    fieldDatabase: '数据库',
    fieldUsername: '用户名',
    fieldPassword: '密码',
    fieldSqlQuery: 'SQL 查询',
    fieldContentColumns: '内容列',
    fieldMetadataColumns: '元数据列',
    fieldIdColumn: 'ID 列',
    fieldTimestampColumn: '时间戳列',
    rdbmsQueryPlaceholder: '留空则加载所有表',
    mysqlDescription: '连接 MySQL 数据库，通过 SQL 查询同步表数据',
    mysqlQueryTip:
      '用于从数据库提取数据的 SQL 查询，例如 SELECT * FROM products WHERE status = "active"。',
    mysqlContentColumnsTip:
      '逗号分隔的列名，这些列的值会合并为用于向量化的文档内容。',
    mysqlMetadataColumnsTip:
      '逗号分隔的列名，这些列会保存为文档元数据，不参与向量化。',
    mysqlIdColumnTip: '作为唯一文档 ID 的列。未填写时使用内容哈希。',
    mysqlTimestampColumnTip:
      '用于增量同步的日期时间或时间戳列。仅拉取上次同步后修改的行。',
    postgresqlDescription: '连接 PostgreSQL 数据库，通过 SQL 查询同步表数据',
    postgresqlQueryTip:
      "用于从数据库提取数据的 SQL 查询，例如 SELECT * FROM products WHERE status = 'active'。",
    postgresqlContentColumnsTip:
      '逗号分隔的列名，这些列的值会合并为用于向量化的文档内容。',
    postgresqlMetadataColumnsTip:
      '逗号分隔的列名，这些列会保存为文档元数据，不参与向量化。',
    postgresqlIdColumnTip: '作为唯一文档 ID 的列。未填写时使用内容哈希。',
    postgresqlTimestampColumnTip:
      '用于增量同步的日期时间或时间戳列。仅拉取上次同步后修改的行。',

    // Google Drive 相关
    googleDriveDescription: '连接 Google Drive，同步文档和文件',
    google_drivePrimaryAdminTip: '拥有管理员权限的 Google 账户邮箱',
    google_driveTokenTip:
      '客户端配置需要先完成 Google 授权。已授权的令牌可直接使用。',
    google_driveMyDriveEmailsTip:
      '仅服务账号支持：要索引的用户邮箱，用逗号分隔。OAuth 连接请留空。',
    google_driveSharedFoldersTip: '要索引的共享文件夹 URL，用逗号分隔',

    // Gmail 相关
    gmailDescription: '连接 Gmail 邮箱，同步邮件内容',
    gmailPrimaryAdminTip: '拥有管理员权限的 Gmail 账户邮箱',
    gmailTokenTip: '客户端配置需要先完成 Google 授权。已授权的令牌可直接使用。',

    // Discord 相关
    discordDescription: '连接 Discord 服务器，同步消息和附件',

    // Moodle 相关
    moodleDescription: '连接 Moodle 学习平台，同步课程和资源',

    // RSS 相关
    rssDescription: '连接 RSS 或 Atom 订阅，同步文章',
    rssFeedUrl: '订阅地址',
    rssBatchSize: '批次大小',
    rssSyncDeletedFilesTip:
      '镜像当前订阅清单。条目因窗口滚动移出订阅时，也会删除本地历史文档，即使原文仍存在。如需保留历史，请保持关闭。',

    // IMAP 相关
    imapDescription: '通过 IMAP 协议连接邮箱，同步邮件内容',
  },
}

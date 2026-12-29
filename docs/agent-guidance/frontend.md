# Web 前端开发指南

从用户手上的任务开始。先确定这次操作改变什么、依据来自哪里、意外中断后哪些工作还能继续，再选择组件和布局。本文是 [AGENTS.md](../../AGENTS.md) 的前端专题。[团队手册](../../AI前端技术栈开发规范.md) 用实例解释取舍。

## Organization

### 按变化原因安排代码

| 正在解决的问题                         | 优先查看                                                                                                        | 这里负责什么                                                   |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| 操作一次、焦点归还、组合输入、键盘选择 | [ui](../../src/components/ui/)                                                                                  | 浏览器语义和无障碍交互。接收值与回调，不知道哪个业务接口在供数 |
| 输入、消息、滚动、执行步骤等可复用交互 | [patterns/chat](../../src/components/patterns/chat/)                                                            | 组合控件，保留阅读位置和交互状态                               |
| 一轮回答、来源、附件、成果             | [chat](../../src/components/chat/)                                                                              | 解释已规范化的消息和事件，把用户动作交回拥有者                 |
| 搜索、对话或编排的具体任务             | [pages](../../src/pages/) 下对应功能                                                                            | 持有业务选择、运行归属和路由上下文，决定哪些操作可用           |
| 页面框架、常驻导航和窄屏入口           | [page-templates](../../src/components/page-templates/) 与 [AppShell](../../src/components/layout/app-shell.tsx) | 提供稳定的空间和导航，避免切面板时重挂整页                     |

按已有能力组合，允许在最接近用户任务的地方试验新交互。第二个场景出现时，提取共同的行为与状态转换。若两处只共享外观，复用样式或子组件即可。改变共享默认值前查调用方，尤其是分享、嵌入、受控表单和弹层里的调用。

新增模块使用命名导出，内部跨模块引用用 `@/`。组件名与 hook 名沿用仓库约定。新增懒路由用 [route-loading.tsx](../../src/lib/route-loading.tsx) 的 `lazyPage`，写法见 [Data 的路由加载](runtime.md#路由加载)。拆分优先隔离协议适配、状态转换、视图和测试，文件上限及基线见 [验证指南](verification.md#scope)。

### 状态有明确的归属和寿命

- 聚焦、候选高亮和未提交的搜索字留在控件内。需要跨视图协调的选择交给 feature 或 Zustand。派生值从当前输入直接算，避免用 Effect 互相同步副本。
- 服务器资源、缓存、加载和错误由领域 Query 管理。路由预取和组件读取复用相同的 key 与 query options。表单验证、乐观变更和回滚只设一个拥有者。见 [Data](runtime.md#data)。
- 消息增量写入所属线程。高频更新按帧通知，提交、停止、切换身份时正确收口。长列表先定位重渲染和布局成本，再决定是否虚拟化，回测选字、查找、动态行高和焦点。
- 用稳定的会话、消息和资源标识确定是否延续状态。主题、语言、标题、数组下标和当前滑块值通常不能代表身份。退出登录或切换租户时，旧数据、旧请求和旧预览都不能进入新范围。

## UI

### 从一个可验证的任务设计界面

| 时刻 | 先呈现                           | 用户能控制的事                     | 需要防止的错误                                       |
| ---- | -------------------------------- | ---------------------------------- | ---------------------------------------------------- |
| 起草 | 输入框、实际可选的资料和当前目标 | 增删附件、选择应用、修改建议       | 建议覆盖草稿，选择器误发送，未就绪的文件被当作已上传 |
| 提交 | 这次带上的上下文和请求状态       | 继续阅读，按能力停止或更正         | 把新选择追写到上一轮，重复提交                       |
| 运行 | 正在发生的可观察事件             | 展开步骤、自主滚动、复制已到达内容 | 虚构进度，滚动或播报每个增量，连接结束就显示成功     |
| 核对 | 结论旁的引用、明确的出处         | 预览、逐条对照、跳到原文、回到原句 | 把召回当引用，把相关性当事实可信度                   |
| 继续 | 可用的结果、未完成部分、恢复入口 | 编辑、追问、下载、显式重试         | 预览失败抹掉正文，重试重复产生外部影响               |

允许调整顺序和形态。例如，检索问题适合先答后查证，审批需要先展示操作对象和影响，编排故障则可能先显示失败节点。不要为凑齐流程显示没有数据或没有实现的步骤。

### 输入与上下文

[HomeComposer](../../src/pages/home/components/home-composer.tsx) 连接应用、工具、模型与附件，[ChatComposer](../../src/components/chat/chat-composer.tsx) 协调提交和停止，[PromptInput](../../src/components/patterns/chat/prompt-input.tsx) 提供表单语义。产品动作与协议字段按能力接入。

- 输入建议只改草稿。已输入时保留原文，追加的操作要能辨认、能撤回或直接编辑。选中模型已由选择器说明时，避免额外展示一份同样的信息。发送前可核对应用指定的知识库和模型、自己选的连接器与附件。模型能力按服务端声明展示，缺少信息时保留未知状态。提问和回答共享的[本轮上下文](../../src/components/chat/context-manifest-summary.tsx)只在回答一侧展开，保留与当时模型的对应关系。真实的引用与工具执行各自根据本轮事件呈现。
- 应用能检索知识库时，提问可以限定文档。范围是一段对话的，留到读者去掉为止，每个问题随 `doc_ids` 发出，重试、改写和排队都沿用它自己的那份。界面和消息只存 ID，名称由 [useScopedDocuments](../../src/hooks/use-scoped-documents.ts) 查，查不到和已删除要分开写。空列表不能发，服务端会当成什么都不搜。入口只由 [DocumentScopeContext](../../src/lib/chat/document-scope.ts) 决定，模型对比、分享和浮窗没有它。这时草稿里的 `@` 选文档，应用和连接器从按钮进入。
- `/` 跳到输入框。它是单键快捷键，输入文字或有浮层时不起作用，可在外观设置里关闭。
- 表单内的选择、切换、附件和历史入口显式使用 `type="button"`。区分输入法确认、候选选择、换行和发送。搜索框的 Enter 留给搜索，消息框遵循项目的 Enter 发送与 Shift+Enter 换行约定。
- 跨语言、换肤、调整阅读字号、开关预览时保留输入节点、光标和草稿。切会话时按各自归属恢复或清理。选择与提交快照参考 [home-context](../../src/pages/home/utils/home-context.ts)。[带附件重试](../../src/pages/home/hooks/use-home-retry.ts)只在身份、模型和连接器集合一致时复用原文件 ID。
- 对回答中选中的一段追问时，引用和问题写进同一条消息：引用以 Markdown 引用块放在前面，后端没有单独的字段。写入、拆开和放回草稿都用 [quoted-question](../../src/lib/chat/quoted-question.ts)。会话标题、目录和排队列表只显示问题部分。

### 回答、轨迹和证据

- [ChatTranscript](../../src/components/chat/chat-transcript.tsx) 适合消息列表。[SearchTurnList](../../src/pages/search/detail/components/search-turn-list.tsx) 以搜索轮次组织摘要和命中。共享内容渲染、执行语义和引用行为，保留不同任务的信息结构。
- [RunTimeline](../../src/components/chat/run-timeline.tsx) 通过 [RunTrace](../../src/components/patterns/chat/trace.tsx) 将已观察事件交给 [Trace](../../src/components/ui/trace.tsx)。在画布里验证空格键与 Enter，手动展开应保持阅读位置。折叠时仍指出失败和未确认项。不要从正文猜测模型隐式思考、工具成功或百分比。完成、断流和取消的依据见 [Streaming](runtime.md#streaming)。
- 深度研究的日志是后端写的英文句子，[parse-research-log](../../src/lib/chat/parse-research-log.ts) 按原句识别成步骤。后端改了句子要同步这里，认不出的行会原样显示。
- 对话正文的引用写文档名和页码，窄屏有页码时只写页码。搜索摘要的命中列表按编号对应，用 [CitationMarks](../../src/components/chat/chat-workspace-context.ts) 换回编号。按一次引用就在回答旁打开原文，没有坐标、打不开或格式不支持时写明原因并显示保存的片段。用原编号找片段，用本轮首次引用顺序翻页。未引用命中留在「全部片段」。跨轮切换要同时传递消息、引用集合和目标视图，见 [CitationChip](../../src/components/chat/citation-chip.tsx) 和 [EvidencePanel](../../src/components/chat/evidence-panel.tsx)。
- 宽屏可以并排读写，窄屏侧滑层要能关闭并回到触发点。悬停预览不移动焦点，触屏与键盘也能固定查看。保留已打开成果的滚动位置，非当前面板退出焦点和布局。范围结束时释放对象 URL、订阅和临时文档。
- 富文本经过 [StreamingXMarkdown](../../src/components/chat/streaming-x-markdown.tsx)。代码高亮交给 [Worker 客户端](../../src/components/chat/code-highlight-client.ts)，失败仍可读和复制纯文本。模型输出与工具结果按 [Security](runtime.md#security) 处理，分享入口还要遵守 [Embed](runtime.md#embed)。

### 组件选型和迁移

原生控件能满足需求时，优先利用浏览器已有语义。例如补充统计可用 `details`，互斥选择可用具名 radio。需要组合、定位或复杂键盘交互时从现有组件开始。工作区用 [Base UI](https://base-ui.com/react/handbook/composition) 处理组合和焦点，按子路径导入并隔离在 [ui](../../src/components/ui/)。页面传递明确的值、动作与可访问名称。

[components.json](../../components.json) 对应 shadcn 的 `base-nova`。引入上游源码前，对比依赖、样式、键盘行为和既有组件，保留本地适配、令牌与来源声明。优先采用可直接接入的官方组件源码和组合示例。具体来源、业务边界和升级复测见 [AI Elements 实现清单](../ai-elements.md)。领域请求继续由现有客户端和流处理层负责。

| 迁移对象                                              | 验证行为                                                                                                                                                                                                                                                                                           |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 组合触发器                                            | `render` 或兼容 `asChild` 只产生一个可交互元素，ref、名称、事件与禁用状态落在目标元素上                                                                                                                                                                                                            |
| 复选框、分段选择、滑块                                | 标签可点击，表单值正确，方向键跳过禁用项，小数步长和大步长符合参数单位，Enter 不误提交。数字输入期间只有范围内的值进表单，离开时才收敛到范围内                                                                                                                                                     |
| 远程 [Combobox](../../src/components/ui/combobox.tsx) | 搜索字、当前页候选和已选 ID 独立。组合输入结束后再查，清空、翻页、失败重试和晚到响应不篡改已选值                                                                                                                                                                                                   |
| Tabs 与折叠区                                         | 离场时同一时刻只有一个有效面板。需要保留内容时验证草稿、滚动和 iframe 身份。核对实际状态属性与动效                                                                                                                                                                                                 |
| Dialog 与浮层                                         | [Dialog](../../src/components/ui/dialog.tsx) 默认不进顶层，由组件移入、圈住并归还焦点，显式 `modal` 走原生模态。两者关闭时立即卸载内容，离场动画播放的是一张不可操作的[快照](../../src/components/ui/exit-picture.ts)。检查 Portal 所在主题子树与原生模态边界，嵌套 Esc 每次仅关闭最上层并归还焦点 |

### 根据用户意图选控件

- **改变某项设置**。固定候选使用 [Select](../../src/components/ui/select.tsx)，需要检索时使用 [可搜索单选](../../src/components/ui/select-with-search.tsx) 或 [多选](../../src/components/ui/multi-select-with-search.tsx)。让触发器始终显示已选项。清空搜索词、没有匹配项与清除选择分别处理。
- **执行动作**。对资源重命名、复制或删除用 [ActionMenu](../../src/components/ui/action-menu.tsx)。需要输入查询和分组检索的入口复用基于 Autocomplete 的 [Command](../../src/components/ui/command.tsx)。[命令面板](../../src/lib/commands/command-palette.tsx) 在搜索框里用 Tab 和 Shift+Tab 切换范围。输入期间最后一行始终是「问 Cairvo」，没有其他结果时它就是高亮项，按 Enter 会带着问题打开新会话。组合输入期间按 Enter 或点击都不能执行动作。问题只在内存里交给首页一次，不进 URL、存储和日志。
- **在原位置核对**。[行内引用](../../src/components/patterns/chat/inline-citation.tsx) 的鼠标预览使用 HoverCard。点击、键盘和触屏共享同一个触发按钮，页面有原文面板时直接打开原文，没有时通过 [Popover](../../src/components/ui/popover.tsx) 固定可操作的详情。J 和 K 只在焦点位于引用或原文面板时切换引用。浮层沿用触发点的[局部主题与挂载目标](../../src/components/ui/portal-theme.ts)，在明暗混合预览和原生模态内部都要检查最终位置。
- **进入一段独立操作**。独立编辑使用 [ModalContent](../../src/components/ui/modal-primitives.tsx)，侧边编辑使用 [Sheet](../../src/components/ui/sheet.tsx)。需要先确认后继续的操作使用 [ConfirmDialog](../../src/components/ui/confirm-dialog.tsx)。在上层菜单和下层表单之间切换时保留草稿。若触发点随删除消失，把焦点移到下一可操作行或添加入口。

### 页头、列表和筛选

- 页头由页面声明，由外壳画。页面把标题、上级位置和操作交给[页面模板](../../src/components/page-templates/)或 [PageHeader](../../src/components/patterns/page-header.tsx)，它们在外壳里占用外壳的顶栏，在分享页、嵌入页、弹窗和嵌套模板里显示在页面内。编辑器、对话这类自带整条工具栏的页面用 [WorkbenchBar](../../src/components/layout/workbench-header.tsx)，栏宽随导航展开和收起变化，内容的取舍用容器查询，不用视口断点。页面不再另画一条栏。外壳已经是 `main` 地标，页面里也不再加。
- `actions` 传 [HeaderAction](../../src/components/patterns/header-action-row.tsx) 列表，宽屏和手机的样子由页头决定。`primary` 标出一个主操作，手机上只有它留在栏里，其余收进“更多操作”菜单。`back` 标出返回上级的动作，手机上是标题前的箭头。按钮以外的控件放进 `control`，有多个选项时再用 `menu` 写出它在手机菜单里的内容。
- 手机上放不下的表格改成列表，不要藏列或横向裁切。[DataTable](../../src/components/patterns/data-table.tsx) 传 `record`，每行就变成一条记录，标题和状态在前。手写的表格用 `useIsPhone` 在同一断点换成 [RecordList](../../src/components/patterns/record-list.tsx)。
- 筛选项少、每项的当前值写在自己的按钮上就够时，用 [FilterBar](../../src/components/patterns/filter-bar.tsx)，手机上按钮排成一行横向滚动。筛选项多或常常多选时，用 [FilterToolbar](../../src/components/patterns/filter-toolbar.tsx)，已选的值逐个列在下方，可以单独去掉，手机上除搜索外都收进一个弹层。调整控件在手机上的先后要改文档顺序，不用 CSS `order`，否则 Tab 的顺序和看到的不一致。

### 布局、视觉与可访问性

- 页面模板提供起点。管理任务可用 Console 或 List，需要并读时可用 SplitDetail，复杂编排按任务选择 Studio 或独立画布。标题与操作的写法见[页头](#页头列表和筛选)，二级导航复用壳层的注册机制。确需新布局时说明哪些状态应该在导航、收起和窄屏转换中留存。
- 首次没有内容、筛选无结果、无权限、请求失败、正在加载分别给出有效动作。参考 [EmptyStart](../../src/components/patterns/empty-start.tsx) 和 [页面状态](../../src/components/patterns/page-states.tsx)。局部失败尽量在原位置恢复。
- 每个操作有可读名称、可见焦点和键盘路径。选中、错误、进行中同时有文字或图形信号。流式期间保持焦点，使用适量的 `aria-live` 与 `aria-busy`，避免多个区域重复宣布同一段内容。
- 以语义令牌表达颜色、层级、字号、间距和动效。用 `EntityAvatar`、`ProviderLogo`、`FileKindTile` 区分实体、供应商与文件。画布和图表从同一方案读色，嵌入根使用 `ScopedTheme`。细节见 [视觉设计](../../src/themes/design-system.md) 和 [主题工程](../../src/themes/development-guide.md)。
- 页面输入优先用共享 Input、Textarea 或具体的输入模式。确需原生能力时说明缺口。现有设计 lint 检查原始色值、头像、动效和直接引入 antd 等问题，规则以 [ESLint 配置](../../eslint.config.js) 为准。
- 预览器、编辑器、图表和语法包按真实使用时机加载。为按需功能提供就地等待、失败与降级。既看首次访问，也看用户首次触发的延迟和长对话输入响应。按[验证矩阵](verification.md#scope)运行相关检查并实际操作。

## i18n

### 界面语言与用户内容分开

1. 界面文案放到相应 namespace，中英同步，插值和复数交给 i18next。用户命名、模型回答、引用原文、协议值、DSL 和工具参数保持原样。韩语预览缺少的 key 自动回退英文，各域的译文数与回退数登记在 [status.ts](../../src/locales/ko-KR/status.ts)，`creative` 域在 [creative-status.ts](../../src/locales/ko-KR/creative-status.ts)。增删 key 或补译文后更新计数，由 [korean.test.ts](../../src/locales/__tests__/korean.test.ts) 核对。
2. [locale-registry](../../src/locales/locale-registry.ts) 管理语言与资源入口。外部语言码先经 `normalizeLocale`。[route-locales](../../src/locales/route-locales.ts) 决定按域加载范围，测试预加载留在测试入口。不要为了一个共享按钮导入整个业务域。
3. [i18n.ts](../../src/locales/i18n.ts) 中的 `setProductLanguage` 在资源就绪后提交偏好。失败保留原页面。用 `getProductLanguage()` 读偏好，用 `getCurrentLanguage()` 格式化当前界面的日期、数字和相对时间。同步文档的 `lang` 与 `dir`，避免给工作区加语言 key 导致重挂。
4. 分享页的 `useRouteLocale` 在卸载时释放覆盖。独立 Widget 通过 `IsolatedLocaleBoundary` 管理自己的实例。临时覆盖不回写宿主或产品偏好。模型回复语言、检索范围和工具的 `language` 参数独立于界面语言。
5. 已登记类型的翻译域使用 `useTypedTranslation`。修改其目录后运行 `npm run i18n:types`，检查生成差异。用 `npm run check:i18n-types`、`npm run lint:i18n-agent` 和实际切换语言验证。切换时检查缺失键、长标签、插值、复数和草稿留存。

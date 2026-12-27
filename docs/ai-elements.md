# AI Elements 在 Web 里的实现

需要折叠一次检索或工具运行时，从 [Trace](../src/components/ui/trace.tsx) 开始。需要给一句话附上可操作的证据时，从 [InlineCitation](../src/components/patterns/chat/inline-citation.tsx) 开始。两者都由业务传入内容和动作，不发请求，也不解释流协议。

## 从实际使用路径决定取舍

先在真实页面验证能否读完、核对来源、继续编辑或中断任务。再用测量结果优化加载和渲染。缩减注册表代码时只移除未使用的变体，保留键盘、触屏、焦点和必要的状态反馈。

### 版本、失败定位与执行回执

下表比较 `2fcc7f50` 和本轮改造后的 Web 生产构建。Chrome 159 在相同视口和受控接口下操作真实页面，改造后另用 WebKit 复测。请求次数能反映浏览器行为，无法证明远端服务完成了操作。

| 想做的事                     | 改造前                                                                | 改造后                                                                                                                                   |
| ---------------------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| 查明某次修改影响了什么       | 在发布窗口查找一条历史记录，下载后自行核对                            | 从画布进入“版本历史”，选中版本即与当前草稿对照。可换成另一个版本，也能看到刚新增、尚未保存的节点。只移动节点不会产生差异。               |
| 沿用旧版继续编辑             | 下载配置后再自行创建                                                  | 确认名称后创建私有、未发布的独立 Agent。请求结果不明时先核对列表，双击只发一次。原画布保留，发布操作明确针对当前草稿。                   |
| 找到历史或当前运行的失败节点 | 展开日志后到步骤详情里找错误，再返回画布查节点                        | 顶部显示失败步骤、已知错误类型和建议。示例保留 2 个应用调用位置，另有 2 个框架调用可展开。定位后原节点居中并获得焦点，未发出的消息保留。 |
| 判断沙箱是否真的跑通 Python  | 单条反馈无法核对进程结果，390 和 320 像素视口分别横溢 126 和 223 像素 | 测试区给出退出码和耗时，标准输出与错误输出分别查看和复制。两种宽度横溢都为零，测试过程中没有保存设置的请求。                             |

版本工作区和运行日志在用户聚焦、指向或打开入口时加载。加载期间保留对话框标题与关闭途径。构建时只从动态导入的预加载列表移除调用模块已经静态导入的脚本，保留 HTML 入口、样式和其他分支的依赖。

### 选择、确认与任务进度

以下对比使用 `a91ec44d` 和接入五项模式后的 Web 生产构建。Chrome 159 在相同的受控接口、视口和阅读字号下操作实际页面。触屏为模拟输入。请求计数记录浏览器发出的调用，无法据此推断外部服务的执行结果。

| 用户操作                           | 接入前                                                                      | 接入后                                                                                                            |
| ---------------------------------- | --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| 在 390px 首页核对应用范围          | 展开清单，输入框下移 90px                                                   | 打开卡片，输入框位移 0px。应用指定的模型和知识库单列。本轮检索到 3 个片段、引用 2 个时，可从记录直接打开全部 3 个 |
| 带两份文件重试一次失败的回答       | 两次请求分别带 2、0 个文件 ID                                               | 两次都带原来的 2 个 ID。切换模型或连接器后先提示恢复选择或重新添加，保留原问题                                    |
| 给图片和工具选模型                 | 按厂商列出模型。在 320px 宽、125% 阅读字号下，工具按钮与模型选择器重叠 77px | 按已确认的能力分组，保留当前值。同一条件下两个控件间距 8px                                                        |
| 390px 宽度下搜索同名模型的具体连接 | 输入「法务组」后，搜索框从屏幕上方跳到下方，纵向移动 448px                  | 向上展开时保留搜索面板高度，筛到一项和零项时搜索框位移均为 0px                                                    |
| 在设置里手动调用 MCP 工具          | 编辑 JSON 后点「运行」立即发出请求                                          | 先核对服务、工具和参数。修改、取消或双击「核对调用」都发出 0 次请求，点击「仅允许一次」发出 1 次                  |
| 保存记忆增量计划                   | 先读 7 项统计，再展开来源分组                                               | 首屏列出 3 个待分析来源、3 批任务和 1 个受阻来源。保存后另行提交分析                                              |
| 处理记忆与知识库任务               | 先读批次 ID 和统计。知识库失败任务也有满格进度条                            | 先看到需要处理的子任务和原因。明确显示已分析 2/6 与审核入口。知识库只为有可靠进度的运行项显示进度条               |

### 回答阅读与证据

下表比较 `3f929477` 与上一轮回答界面接入后的本地 Web 生产构建。两边在 Chrome 159 使用相同的受控接口、流式事件和视口。窄屏通过触屏模拟验证。测量值用于复核这些场景，不能推算模型速度或线上表现。

| 操作                           | 接入前                                                                              | 接入后                                                                                         |
| ------------------------------ | ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| 在首页查看一次检索的日志       | 展开“1 步”，再展开“检索知识库”                                                      | “检索知识库”直接显示命中数，一次展开可读。无日志时只显示状态，后续工具出现时保持检索的展开状态 |
| 定位 Agent 失败                | 标题只有计数，错误排在输入输出后。两种视口下共 6 次空格键切换都失败                 | 唯一失败项直接显示操作名，展开先看到错误。6 次空格键切换都成功，输入输出只在详情中出现         |
| 扫读一组引用                   | 长标题截断，卡片遮住下一步。首次悬停中位数 377 ms                                   | 空间足够时卡片显示在编号上方，长标题换行，百分比标为相关度。首次悬停中位数 138 ms              |
| 核对只有示例的回答             | 接口返回 3 个片段时，`x<sup>2</sup>` 变成“引用 3”，行内代码里的 `[ID:0]` 也计入来源 | 数学上标和代码保持原样。只标记“检索到 3 个片段 · 未引用”，一次操作可查看全部片段               |
| 在 320px 窄屏展开 45 行代码    | 对话下移 1,440px，直接到了末尾                                                      | 保留原来的阅读位置。切换换行也不跳动，“回到最新”在滚动区下方                                   |
| 用键盘重试、删除和删空附件     | 按钮消失后焦点落到页面                                                              | 依次归焦当前附件操作、相邻附件操作和输入框，保留草稿与选区                                     |
| 在技能页折叠目录后用浏览器后退 | 预览已返回，选中的文件仍藏在目录里                                                  | 自动展开选中文件的父目录，其余分支保持原状态                                                   |

同一份回答里的公式、行内代码、缩进代码、围栏代码和 HTML 代码块保持原文。文档自带的同名脚注标签也不会生成证据按钮。正文、来源列表和证据面板共用解析结果。

悬停时间取两版各 8 个新浏览器上下文的首次打开。固定 1440 × 940 视口，开启减少动效，从指针移入开始计时，直到卡片完成定位的首个可见帧。手动展开步骤和代码不会触发“有新内容”，只有视口下方确实收到新回答时才提示。折叠代码按源文件行数计数，复制、下载和全屏始终使用完整内容。

## 源码从哪里来

[shadcn/ui 的 AI Elements](https://ui.shadcn.com/docs/ai-elements) 按用户任务组织示例。组件名和安装名有时不同。[Trace](https://ui.shadcn.com/docs/components/base/trace) 有独立的注册表文件。[Inline Citation](https://ui.shadcn.com/docs/ai-elements/base/inline-citation) 给出 [HoverCard 与 Button 的组合源码](https://github.com/shadcn-ui/ui/blob/c666d3cf934de461faf5ebfb24717cf06ab3bbd5/apps/v4/examples/base/inline-citation-demo.tsx)，直接从示例的 Citation 组件适配。

2026-12-12 至 2026-12-13 核对了 [Base UI 示例](https://github.com/shadcn-ui/ui/tree/c666d3cf934de461faf5ebfb24717cf06ab3bbd5/apps/v4/examples/base) 和 [base-nova 注册表](../components.json)。表内摘要为下载时各条目 `files[0].content` 的 SHA-256 前 16 位，登记的是改动前的源码。上游示例与注册表分别发布，注册表链接会更新。

| 上游源码                                                                 | SHA-256 前缀       | 本地实现和适配                                                                                                                                           |
| ------------------------------------------------------------------------ | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [marker](https://ui.shadcn.com/r/styles/base-nova/marker.json)           | `6b0a6a0f510ac210` | [Marker](../src/components/ui/marker.tsx) 保留 Base UI 的 render、图标与内容插槽，分隔线、链接和图标规则随版本面板加载。                                 |
| [trace](https://ui.shadcn.com/r/styles/base-nova/trace.json)             | `caf842955e70affe` | [Trace](../src/components/ui/trace.tsx) 保留八个部件，使用本地 Collapsible、Lucide 及[按需加载的动效](../src/components/ui/trace.css)。                  |
| [hover-card](https://ui.shadcn.com/r/styles/base-nova/hover-card.json)   | `dbac09bf55d501e4` | [HoverCard](../src/components/ui/hover-card.tsx) 使用 Base UI Preview Card，跟随最近的主题和模态容器。                                                   |
| [message](https://ui.shadcn.com/r/styles/base-nova/message.json)         | `64e9ae0f9d1e268b` | [Message](../src/components/ui/message.tsx) 以有名称的 article 承载头像、正文和操作。                                                                    |
| [bubble](https://ui.shadcn.com/r/styles/base-nova/bubble.json)           | `cef49b9490c90d90` | [Bubble](../src/components/ui/bubble.tsx) 只保留问题使用的弱底色气泡和正文。                                                                             |
| [input-group](https://ui.shadcn.com/r/styles/base-nova/input-group.json) | `e9572638981a991d` | [InputGroup](../src/components/ui/input-group.tsx) 使用 fieldset、上下附加区和多行输入。内联模型选择使用小号 InputGroupButton。                          |
| [item](https://ui.shadcn.com/r/styles/base-nova/item.json)               | `978f1936e52629e7` | [Item](../src/components/ui/item.tsx) 保留确认区所需的六个部件，允许提示文字和操作换行。                                                                 |
| [attachment](https://ui.shadcn.com/r/styles/base-nova/attachment.json)   | `a9f6d071c1e70bda` | [Attachment](../src/components/ui/attachment.tsx) 只引入附件列表使用的八个部件，上传、重试与删除仍由调用方处理。                                         |
| [code-block](https://ui.shadcn.com/r/styles/base-nova/code-block.json)   | `226b3c2e6114a8e1` | [CodeBlock](../src/components/ui/code-block.tsx) 保留可键盘滚动的代码区，[工具条](../src/components/chat/CodeBlock.tsx) 提供复制反馈、换行、下载和全屏。 |

这些文件采用 [shadcn/ui MIT 许可](../public/shadcn-ui-license.txt)，随 Web 构建分发。注册表中的路径别名、图标占位符和颜色改为本仓约定。[Vercel AI Elements](https://github.com/vercel/ai-elements) 的 [Message](../src/components/patterns/chat/message.tsx) 和 [PromptInput](../src/components/patterns/chat/prompt-input.tsx) 适配层继续保留 Apache 2.0 来源与修改说明。

## 21 个官方模式如何落到产品

19 个模式已有产品入口。其中本轮的 3 个限定在能提供相应数据的场景，另有 2 个等待服务端提供可核对的记录。

### 版本管理和诊断使用的 3 个模式

- [Checkpoint](https://ui.shadcn.com/docs/ai-elements/base/checkpoint) 沿用 [CheckpointDemo](https://github.com/shadcn-ui/ui/blob/c666d3cf934de461faf5ebfb24717cf06ab3bbd5/apps/v4/examples/base/checkpoint-demo.tsx) 的 Marker 和操作按钮。示例的恢复动作截断本地消息列表。这里用[真实版本和当前草稿](../src/pages/agent/version-dialog/history.tsx)比较节点、端口、连线与配置，展示变化的字段和可公开的数值。创建副本从[已验证的快照](../src/pages/agent/version-dialog/snapshot.ts)重新生成 DSL，去除已知凭据、上传引用、运行值和分享状态。提示词仍是副本配置的一部分，自由文本需要人工检查。[恢复此版本](../src/pages/agent/version-dialog/restore.ts)把这个版本放回同一个 Agent 或流水线：发回服务端保存的完整 DSL，包括凭据和变量，不经过副本的清理。恢复前先把当前画布连同未保存的修改存成一个版本，恢复后可从提示里一步撤销。Ctrl+Z 从恢复后的画布重新开始，不会退回到另一个版本的步骤。名称、权限、标签和已发布的版本不变。会话分叉与撤销工具副作用不在这个入口。
- [Stack Trace](https://ui.shadcn.com/docs/ai-elements/base/stack-trace) 从 [StackTrace 示例](https://github.com/shadcn-ui/ui/blob/c666d3cf934de461faf5ebfb24717cf06ab3bbd5/apps/v4/examples/base/stack-trace-demo.tsx) 适配[应用帧和可折叠的框架帧](../src/pages/agent/features/trace-workbench/components/trace-stack.tsx)。[诊断适配器](../src/pages/agent/adapters/trace-diagnostics.ts)只识别错误中明确出现的 Node 和 Python 调用位置。没有帧时只显示能确认的错误与步骤。定位还需当前画布、节点身份与记录相符，过期或已变更的节点不跳转。
- [Terminal](https://ui.shadcn.com/docs/ai-elements/base/terminal) 从 [CommandRow](https://github.com/shadcn-ui/ui/blob/c666d3cf934de461faf5ebfb24717cf06ab3bbd5/apps/v4/examples/base/terminal-demo.tsx) 适配 Trace 和 CodeBlock，在[管理端沙箱测试](../src/pages/settings/admin/sandbox/sandbox-terminal.tsx)显示一次固定 Python 探测。[完整回执](../src/pages/settings/admin/sandbox/sandbox-receipt.ts)必须包含状态、退出码、执行时间和两个输出流。通过还需要服务端判定成功、退出码为零、标准输出有独立的 `TEST_PASSED` 行。仅有连接标志或配置回显时显示无法验证。该入口不执行用户命令或解释聊天中的工具文本。

### 对话、证据和任务管理使用的 16 个模式

官方示例中的数据、状态和传输需要逐项核实。下面五个入口分别从 [ContextDemo](https://github.com/shadcn-ui/ui/blob/c666d3cf934de461faf5ebfb24717cf06ab3bbd5/apps/v4/examples/base/context-demo.tsx)、[ModelSelectorDemo](https://github.com/shadcn-ui/ui/blob/c666d3cf934de461faf5ebfb24717cf06ab3bbd5/apps/v4/examples/base/model-selector-demo.tsx)、[ConfirmationDemo](https://github.com/shadcn-ui/ui/blob/c666d3cf934de461faf5ebfb24717cf06ab3bbd5/apps/v4/examples/base/confirmation-demo.tsx)、[PlanBasic](https://github.com/shadcn-ui/ui/blob/c666d3cf934de461faf5ebfb24717cf06ab3bbd5/apps/v4/examples/base/plan-basic.tsx) 和 [QueueDemo](https://github.com/shadcn-ui/ui/blob/c666d3cf934de461faf5ebfb24717cf06ab3bbd5/apps/v4/examples/base/queue-demo.tsx) 提取可直接使用的部件和交互。MCP 手动调用使用现有 REST 接口，记忆与知识库使用已有批次、作业和进度记录。

| 模式                                                                             | 产品入口                                                                                                                                      | 业务选择                                                                                                                                                                                                                    |
| -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Context](https://ui.shadcn.com/docs/ai-elements/base/context)                   | [上下文卡片](../src/components/patterns/chat/context-card.tsx) 和[本轮记录](../src/components/chat/context-activity.tsx)                      | HoverCard 预览，Popover 固定。编辑时可移除本轮资源，提交后快照只读。只按实际事件展示调用和引用，缺少真实消耗及有效上限时省略占用率。                                                                                        |
| [Model Selector](https://ui.shadcn.com/docs/ai-elements/base/model-selector)     | [内联选择器](../src/components/chat/ChatModelSelector.tsx) 和[能力分组](../src/components/models/model-task-options.tsx)                      | 采用 InputGroupButton，菜单使用本地可搜索的 Command。按图片、工具需求提示已知能力，保留同名连接、搜索和失败重试。仅用户选择会替换已选模型。                                                                                 |
| [Confirmation](https://ui.shadcn.com/docs/ai-elements/base/confirmation)         | [MCP 手动调用](../src/pages/settings/mcp/mcp-tool-run-dialog.tsx)                                                                             | Item 承载一次确认，Trace 展示结果。[预览](../src/pages/settings/mcp/mcp-tool-confirmation.ts)遮盖已识别的敏感字段，原参数只在确认后提交。超时或只有旧版文本时标为结果未确认。Agent 自动执行仍需服务端提供暂停、授权与恢复。 |
| [Plan](https://ui.shadcn.com/docs/ai-elements/base/plan)                         | [增量来源预览](../src/components/memory/memory-discovery-plan.tsx)                                                                            | 采用嵌套 Trace 列出服务端计划。按来源版本去重，引用的上下文和受阻项分开计数，预览、保存与提交保留各自边界。                                                                                                                 |
| [Queue](https://ui.shadcn.com/docs/ai-elements/base/queue)                       | [子任务队列](../src/components/memory/memory-discovery-queue.tsx) 和[知识库生成任务](../src/pages/knowledge/documents/generate/task-dock.tsx) | 两个入口共享 [TaskGroup](../src/components/patterns/task-group.tsx)。记忆按已分析子任务计数，单独标记待人工核对项。知识库按失败、运行、完成排序，可看日志、重试或停止。                                                     |
| [Inline Citation](https://ui.shadcn.com/docs/ai-elements/base/inline-citation)   | [行内证据](../src/components/chat/citation-chip.tsx)                                                                                          | 句末用编号代替域名。一个编号组可翻页，保留安全原文链接、复制和打开对应证据的入口。                                                                                                                                          |
| [Sources](https://ui.shadcn.com/docs/ai-elements/base/sources)                   | [来源条](../src/components/chat/source-strip.tsx)                                                                                             | 用 Trace 展开本轮的被引片段，收起时保留前两项直达按钮。所有命中另有入口。                                                                                                                                                   |
| [Reasoning](https://ui.shadcn.com/docs/ai-elements/base/reasoning)               | [思考过程](../src/components/chat/reasoning-disclosure.tsx)                                                                                   | Trace 只展示服务端已发出的内容。保留流式跟随、计时与手动展开偏好。                                                                                                                                                          |
| [Tool](https://ui.shadcn.com/docs/ai-elements/base/tool)                         | [工具步骤](../src/components/chat/run-timeline.tsx)                                                                                           | Trace 组合 CodeBlock，显示名称、参数、结果和错误。数值 0、布尔 false 与缺失结果分开处理。                                                                                                                                   |
| [Chain of Thought](https://ui.shadcn.com/docs/ai-elements/base/chain-of-thought) | [运行摘要](../src/components/patterns/chat/trace.tsx)                                                                                         | 合并检索、工具和技能的已观察事件。回答完成后，失败或未确认的步骤仍可见。                                                                                                                                                    |
| [Task](https://ui.shadcn.com/docs/ai-elements/base/task)                         | [Agent 运行时间线](../src/pages/agent/features/runtime-workbench/components/runtime-timeline.tsx)                                             | 以事件身份控制每步展开。先读错误原因，再核对输入、输出。同一错误在已展开步骤和消息中只显示一次。                                                                                                                            |
| [Chat](https://ui.shadcn.com/docs/ai-elements/base/chat)                         | [对话](../src/components/chat/chat-transcript.tsx)                                                                                            | 采用 Message 与 Bubble。已有[滚动模型](../src/hooks/use-chat-scroll-follow.ts)同时维护提问锚点、历史阅读位置和新内容提示，保留单一滚动控制器。                                                                              |
| [Message](https://ui.shadcn.com/docs/ai-elements/base/message)                   | [消息](../src/components/patterns/chat/message.tsx)                                                                                           | 用户气泡靠末端，回答留足表格和代码宽度。头像可选，键盘或触屏都可找到操作。                                                                                                                                                  |
| [Prompt Input](https://ui.shadcn.com/docs/ai-elements/base/prompt-input)         | [编辑器](../src/components/patterns/chat/prompt-input.tsx)                                                                                    | 使用 InputGroup 与 Attachment。保留中文输入法、文件粘贴和拖放、草稿选区、发送与停止。                                                                                                                                       |
| [Suggestion](https://ui.shadcn.com/docs/ai-elements/base/suggestion)             | [首页建议](../src/pages/home/components/home-starters.tsx)                                                                                    | 沿用示例的小号轮廓按钮，选中后编辑草稿，发送仍需用户确认。                                                                                                                                                                  |
| [File Tree](https://ui.shadcn.com/docs/ai-elements/base/file-tree)               | [技能文件](../src/pages/skills/skill-file-tree.tsx)                                                                                           | 采用递归 Collapsible 和 Button 结构。按实际路径分组，方向键可导航，历史切换只展开目标文件的祖先目录。                                                                                                                       |

### 等待可靠记录的 2 个模式

| 模式                                                                     | 保留的行为及理由                                                                                             |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| [Subagent](https://ui.shadcn.com/docs/ai-elements/base/subagent)         | 需要一次明确委派的主从运行标识、状态和结果，刷新后仍可按权限恢复。普通工具调用与父子节点继续显示在执行链路。 |
| [Test Results](https://ui.shadcn.com/docs/ai-elements/base/test-results) | 需要版本化用例、期望结果和批次内逐项判定。单次知识库检索仍展示命中内容、排序和分数。                         |

## 升级时重点复测

- [版本对比和副本](../src/pages/agent/version-dialog/__tests__/checkpoint.test.tsx)覆盖损坏快照、跨画布版本、配置脱敏和连线变更。另从画布复制节点后直接比较，检查未保存草稿、弹窗逐层退出和焦点回到原入口。
- [恢复版本](../src/pages/agent/version-dialog/__tests__/restore.test.tsx)覆盖原样发回的 DSL、先存当前画布、每一步失败、应答丢失、撤销，以及流水线和丢失的画布。
- [失败诊断](../src/pages/agent/features/trace-workbench/__tests__/trace-diagnostics.test.tsx)检查缺失帧、多处失败、节点不再匹配和切换日志。320 像素宽时定位后画布仍可见，不额外提交运行或选择节点。
- [沙箱回执](../src/pages/settings/admin/sandbox/__tests__/sandbox-receipt.test.ts)和[设置页](../src/pages/settings/admin/sandbox/__tests__/sandbox-page.test.tsx)检查异常退出、旧接口、不完整配置、敏感输出、切换提供方与旧请求晚到。编辑后清除旧回执，键盘可开关详情和复制各段输出。

- [首页控件](../scripts/browser/workspace-controls.mjs)检查选模型、打开上下文与 Esc 归焦。带文件发送、重试时核对文件 ID、模型和连接器，上传失败后仍能找回草稿。在小屏、大字号下检查工具栏和回答旁的卡片。
- [MCP 确认](../src/pages/settings/mcp/__tests__/mcp-tool-run-dialog.test.tsx)覆盖修改、取消、重复确认、旧请求晚到与未知结果。确认只绑定这一组实参，关闭窗口不会撤销已发出的调用。
- [记忆批次](../scripts/browser/verify-memory-incremental.mjs)检查分片、受阻项和人工审核入口。[知识库任务](../src/pages/knowledge/documents/generate/__tests__/task-dock.test.tsx)检查失败原因、最新日志、停止与重试对应的任务。
- 同一编号由一个按钮触发。[Preview Card](https://base-ui.com/react/components/preview-card) 负责鼠标路径与预览，[Popover](https://base-ui.com/react/components/popover) 承接固定、键盘和触屏。预览不打断打字，首次点击固定，直接从预览翻页时保留所选来源，在翻页按钮上可用左右键切换。关闭归焦编号。进入证据面板后由面板管理焦点。
- 在 Agent 画布里用空格键和 Enter 开关外层及内层，验证运行事件到达、失败重试、重新展开后都能找回原步骤。手动展开和新文字到达要分别验证。“回到最新”在滚动区下方独占一行，长 JSON 和代码末行都能读全。用 Tab、End 验证可滚动区域、焦点环和末行。
- 替换注册表文件前先比对来源、依赖与插槽。复查亮暗主题、窄屏、动效、表单和实际入口的焦点。构建与浏览器检查见[验证指南](agent-guidance/verification.md)。

# 前端性能重构计划（2026-12-08 基线）

> 本文保留当时的方案和验证条件。当前 Web 实现请从[维护指南](../agent-guidance/verification.md#ai-界面怎样验收)进入。

> **范围**：`src/` 下的 Web 产品面（外壳、对话、知识库、搜索、Agent 画布、设置、分享与浮窗）以及构建配置。不含后端、部署层和 Electron 桌面壳。
>
> **方法**：2026-12-08 对提交 `cdef47fd` 的生产构建做了三组浏览器测量（冷启动、流式回答、路由切换），并按 manifest 统计各路由的静态闭包；随后分三路读码审计（对话与流式、启动与路由、列表、依赖与重复实现）。文中每条证据标注来源：**实测**（本次浏览器或构建输出）、**读码**（2026-12-09 对照源码复核过位置）、**审计统计**（读码审计给出的计数，没有逐项复核）、**推断**（由读码推出、没有单独测量）。
>
> **状态**：实施中。P0 已完成（2026-12-09），P1 的界面迁移与旧组件删除已完成（2026-12-10，未做的部分见 §5 P1 的状态），P2 已实施（2026-12-10，两项体积门槛未到，见 §5 P2 的状态），P3 已实施（2026-12-11，见 §5 P3 的状态），P4 的画布部分已实施（2026-12-24，见 §5 P4 的状态）；§8 的三项已在 2026-12-09 确认。各阶段的进展和实测数字记在[路线图](../engineering-modernization-roadmap.md) ENG-13。
>
> **账本**：在 [工程现代化路线图](../engineering-modernization-roadmap.md) 登记为 ENG-13。与 ARCH-8、ENG-3、ENG-11、ENG-12、HYG-2 重叠的项，进展记在原条目，对照见 §4。技术选型沿用 [AI 工作台 UI 现代化方案](../design-reviews/ai-workbench-ui-plan-2026-11-23.md) §5 的裁决，本文只补充测量结果和执行顺序。

## 1. 结论

1. **技术栈已经是最新主版本，性能差距在架构。** React 19.3、Vite 8（rolldown）、TypeScript 7、Tailwind 4、TanStack Query 5、React Router 7 都在最新主版本；`npm outdated` 列出的 69 个落后依赖里只有 mermaid（11→12）和 motion（14→15）跨主版本。升级依赖换不来量级上的改善。
2. **最严重的问题是长对话。** 第 23 轮对话时，每个流式 chunk 消耗 99 ms 主线程 JS，一条本应 8.3 秒流完的回答要 43.8 秒才渲染完，输入框按键延迟 p95 为 440 ms。原因是对话状态放在页面根部、消息列表全量渲染，成本随历史长度线性增长。
3. **首屏和路由切换是串行的。** 中端档（CPU 降速 4 倍，9 Mbps）下 Home 首次绘制 3.7 秒，Agent 画布最大内容绘制 7.7 秒；登录页要下载 661 KB 的 JS，其中包含整套聊天渲染栈。路由没有 `loader`，代码、语言包、数据依次加载。
4. **目标可以达到。** 按 §6 的门槛，流式、输入、首次绘制和主线程阻塞可以降 70% 以上；首屏体积降 61%–74%；最大内容绘制降 65%–68%。React 与路由本身约 95 KB gzip，是体积的下限。
5. **不换框架，不换路由库。** `route.lazy`、`loader`、`Activity` 已经在安装的版本里，React Compiler 的接入点也由 `@vitejs/plugin-react` 6 提供，只是没有用。全部工作约 40–55 前端人日（估算），分七个阶段，每个阶段可以独立合并和验收。

## 2. 基线（2026-12-08 实测）

### 2.1 测量条件

- 构建：提交 `cdef47fd`，`npm run build`；服务：本机 `vite preview`。
- 浏览器：Chrome 158.0.8127.89，headless，Windows 11 台式机，由 Playwright 驱动。
- 数据：[受控接口夹具](../../scripts/browser/workspace-fixtures.mjs)，没有真实后端和模型。
- 两档环境：**快速档**不做任何限制；**中端档**为 CPU 降速 4 倍，下行 9 Mbps、上行 1.5 Mbps、往返 60 ms。
- 每项只跑了一次，没有取中位数。详细参数见附录 A。

### 2.2 构建产物

| 指标                           | 实测                              | 现有预算 |
| ------------------------------ | --------------------------------- | -------- |
| JS 总量                        | 25.12 MB，713 个 chunk            | 27.4 MB  |
| 入口 chunk gzip                | 79 KB                             | 123 KB   |
| 首屏静态闭包 gzip（JS 加 CSS） | 701 KB，89 个文件，原始 2.42 MB   | 743 KB   |
| 最大 chunk gzip                | 610 KB（html-report，按需加载）   | 656 KB   |
| `dist/index.html` 预加载       | 79 个 modulepreload 加 9 个样式表 | 无       |
| `dist/assets` 与 `dist/vs`     | 34 MB 与 14 MB                    | 无       |

首屏闭包里最大的几项（gzip）：vendor-core 95 KB、入口约 80 KB、`document-images` 分组 75 KB、vendor-ui 64 KB、index CSS 59 KB、reference-replacer 50 KB、vendor-state 48 KB、vendor-x-render 47 KB、图标 22 KB、Shiki 引擎 20 KB。

各路由的静态闭包（入口加路由，gzip）：

| 路由        | 合计     | 主要增量                                        |
| ----------- | -------- | ----------------------------------------------- |
| 知识库列表  | 715 KB   | —                                               |
| 知识库文档  | 852 KB   | —                                               |
| 知识图谱    | 1,101 KB | G6 分包 390 KB                                  |
| 切片页      | 891 KB   | pdfjs                                           |
| 模型供应商  | 735 KB   | —                                               |
| 模型网关    | 1,254 KB | G6 分包 390 KB，图表 chunk                      |
| Agent 列表  | 784 KB   | —                                               |
| Agent 画布  | 1,143 KB | webhook 面板 111 KB、编辑器 82 KB、xyflow 47 KB |
| Explore     | 737 KB   | —                                               |
| Search 详情 | 1,132 KB | G6 分包 390 KB                                  |
| 分享页      | 811 KB   | 与主应用共用入口                                |

### 2.3 冷启动

| 路由        | 档位 | JS 请求数 | JS 传输量 | 首次绘制 | 最大内容绘制 | 主线程阻塞 | 脚本执行 |
| ----------- | ---- | --------: | --------: | -------: | -----------: | ---------: | -------: |
| 登录页      | 中端 |        86 |    661 KB |    3.1 s |        3.1 s |   1,056 ms |   996 ms |
| Home        | 中端 |        93 |    725 KB |    3.7 s |        3.7 s |   1,528 ms | 1,540 ms |
| Search 详情 | 中端 |       109 |  1,148 KB |    3.7 s |        5.4 s |   2,202 ms | 2,260 ms |
| Agent 画布  | 中端 |       142 |  1,167 KB |    4.9 s |        7.7 s |   4,305 ms | 4,128 ms |
| 登录页      | 快速 |        86 |    661 KB |   未取到 |       未取到 |      64 ms |   127 ms |
| Home        | 快速 |        93 |    725 KB |    1.9 s |        1.9 s |     207 ms |   265 ms |
| Search 详情 | 快速 |       109 |  1,148 KB |    0.8 s |        1.2 s |     209 ms |   370 ms |
| Agent 画布  | 快速 |       142 |  1,167 KB |    0.9 s |        1.6 s |     249 ms |   461 ms |

样式为 9 个文件，传输 67 KB，解码后 424 KB。快速档数字波动大（Home 比 Search 慢，与体积不符），登录页的绘制指标没有采到；后文的目标一律以中端档为准。

### 2.4 流式回答

快速档，Home 应用对话。夹具以每 25 ms 一个、共 331 个 chunk 的速度下发一条 6,586 字符的 Markdown 回答，流本身持续 8.3 秒。先发一轮预热，测第 2 轮；再补 20 轮历史，测第 23 轮。

| 指标                   | 第 2 轮 |  第 23 轮 |
| ---------------------- | ------: | --------: |
| 每个 chunk 的脚本耗时  | 15.1 ms |   99.4 ms |
| 回答渲染完成的总时长   |   8.8 s |    43.8 s |
| 主线程繁忙占比         |   87.3% |     99.5% |
| 帧间隔中位数           | 17.6 ms |   86.1 ms |
| 帧间隔 p95             | 18.2 ms |  122.4 ms |
| 最长一帧               |  108 ms |  1,166 ms |
| 长任务数               |       3 |       333 |
| 长任务阻塞合计         |   32 ms | 20,461 ms |
| 样式重算耗时           |  588 ms |  6,118 ms |
| DOM 节点数             |   1,839 |    24,155 |
| JS 堆                  |   36 MB |    142 MB |
| 输入框按键事件耗时 p50 |   56 ms |    368 ms |
| 输入框按键事件耗时 p95 |   72 ms |    440 ms |

第 2 轮时主线程已经有 87% 的时间在忙，没有余量；第 23 轮时渲染比流慢 5.3 倍。CPU 降速 4 倍下的同一测试没有跑出数据（发送动作 60 秒超时），不在本表内。

### 2.5 路由切换

站内首次进入各路由，从点击到页面稳定（400 ms 内无新资源、无 DOM 变化）。

| 目标路由                    | 快速档 |   中端档 | 新增资源      | 首个接口请求发出（中端档） | 外壳是否保留 |
| --------------------------- | -----: | -------: | ------------- | -------------------------: | ------------ |
| `/knowledge`                | 406 ms |   693 ms | 13 个，22 KB  |                     505 ms | 否           |
| 知识库文档                  | 402 ms | 1,118 ms | 37 个，146 KB |                     184 ms | 是           |
| `/settings/model-providers` | 410 ms |   710 ms | 8 个，38 KB   |                      13 ms | 否           |
| `/agents`                   | 406 ms |   750 ms | 10 个，47 KB  |                     587 ms | 否           |
| Search 详情                 | 355 ms | 1,268 ms | 10 个，429 KB |                   1,051 ms | 否           |
| 回到 `/home`（已访问）      | 168 ms |   317 ms | 0             |                     121 ms | 是           |
| 回到 `/knowledge`           | 170 ms |   261 ms | 0             |                       8 ms | 是           |

“外壳是否保留”指导航栏的第一个节点在切换前后是否是同一个 DOM 节点。五个首次进入的路由里有四个把外壳整体换掉了；三个路由的接口请求要等 0.5–1.05 秒才发出。

### 2.6 样式与静态资源

- **样式**（实测）：index CSS 原始 392 KB。其中约 5,600 条自定义属性声明；颜色同时输出十六进制和 `lab()` 两份（1,797 处十六进制、2,186 处 `lab()`、46 个 `@supports` 块）。读码审计估算主题令牌约占 206 KB，工具类约占 152 KB。
- **静态资源**（实测）：`src/assets` 共 30.3 MB，其中 24 个大于 300 KB 的文件占 28.0 MB，集中在 `src/assets/svg/chunk-method/`，是内嵌位图的 SVG，最大的 `media-01.svg` 为 11.2 MB。`src/pages/agent/form/html-report/renderer/header-art.ts` 是 799 KB 的 base64 字符串。
- **未使用的能力**（读码）：路由 `loader` 与 `lazy` 0 处（路由表里 30 处走 `withLoading` 包装的 `React.lazy`）；React 的 `Activity`、`ViewTransition` 0 处；`content-visibility` 0 处；没有安装虚拟化库；React Compiler 未开启，手写 `useMemo` 410 处、`useCallback` 706 处、`memo` 104 处。

## 3. 原因

按对用户的影响排序。

### 3.1 对话渲染的成本随历史长度增长

- **读码**：对话消息存在页面根部的 `useState`（`src/pages/home/hooks/use-home-conversation.ts:59`，Explore、Agent 运行、分享页同样），每个 chunk 都触发整页重渲染。
- **读码**：`src/pages/home/components/ChatSection.tsx` 第 114–214 行在一个 `useMemo` 里对全部消息重新计算，每条助手消息都重新拆一遍思考内容；传给消息行的 `run`、`notice`、`onCopy` 每次都是新对象，消息行的 `memo` 不生效。
- **读码**：`src/components/chat/chat-transcript.tsx:36` 用 `items.map` 渲染全部消息，没有窗口化。
- **读码**：`src/lib/streaming/answer-reducer.ts:293` 每帧对累计全文重新提取思考内容。
- **读码**：`src/pages/agent/components/runtime-chat/runtime-chat-message-list.tsx` 第 113–165 行在每次消息变化时为每条带引用的消息新建一个角标组件类型，Markdown 的 `components` 随之变化。**推断**：所有带引用的历史消息因此在每个 chunk 重新渲染 Markdown。
- **读码**：只有 Search 详情在写入状态前按帧合并（`src/pages/search/detail/hooks/useSearchExecution.ts:129`），其余对话面每帧一次 `setState`。
- **读码**：`@ant-design/x-markdown` 的流式分段只在 ATX 标题处切分（`es/XMarkdown/hooks/useStreaming.js`，且要求段长达到阈值）。**推断**：没有标题的长回答每帧整段重新解析。
- **读码**：同一套对话逻辑有七个界面，事件处理函数 `handleNormalizedEvent` 有三份（`use-explore-runtime-events.ts:50`、`use-agent-runtime-workbench.ts:195`、`use-shared-agent-runner.ts:107`），回答渲染有两套（`RuntimeChatMessageList` 与 `MessageParts`）。

### 3.2 入口闭包里有首屏用不到的代码

- **读码**：`src/lib/router.tsx` 第 21–22 行静态引入 `LoginPage` 和 `HomePage`，Home 带入 ChatSection 和整条回答渲染链（x-markdown、Shiki），登录页和 Home 欢迎视图都用不到。
- **读码**：`src/App.tsx:4` 静态引入 `motion/react` 的 `MotionConfig`；全仓只有 3 个文件使用 motion。
- **读码**：分享页和浮窗与主应用共用同一个入口。
- **读码**：`src/entrypoints/mount-application.tsx` 在入口同步引入 x-markdown 样式和两套可变字体。
- **推断**：若干桶文件把重依赖带进入口，例如 `components/patterns/index.ts` 带入 react-resizable-panels，`stores/index.ts` 带入 immer，命令面板带入 cmdk。

### 3.3 启动与路由切换是串行的

- **读码**：全部路由没有 `loader`，数据在组件渲染后才请求；没有任何预取。
- **读码**：`RouteLocaleBoundary` 包在外壳之上（`src/lib/router.tsx` 第 347–357 行），语言包在提交后的 effect 里才请求，加载完成前返回空或整页加载态（`src/locales/locale-boundary.tsx` 第 48–88 行）。**实测**：首次进入知识库、设置、Agent、搜索时外壳被换掉。
- **读码**：Home 默认要加载 `home`、`chat`、`skills`、`knowledge`、`settings` 五个语言域（`src/locales/route-locales.ts:54`）。审计统计这批语言包为 11 个 chunk、gzip 约 58 KB，其中 `knowledge` 和 `settings` 约占四分之三，没有预加载。
- **读码**：`src/pages/knowledge/KnowledgeDetailLayout.tsx` 第 64–73 行在知识库详情返回前不渲染 `Outlet`，子路由的代码和数据要等它完成才开始加载。
- **读码**：`index.html` 的 `#root` 是空的，JS 执行完之前没有任何内容。

### 3.4 手写分包把无关代码绑在一起

- **读码**：`vite.config.ts` 有约 190 行手写的 `codeSplitting.groups`，并开启了 `includeDependenciesRecursively`。
- **实测**：G6 分包（390 KB gzip）出现在 Search 详情、模型网关和知识图谱三个路由的静态闭包里。Search 详情是因为 `SearchDetailPage.tsx:29` 静态引入思维导图抽屉；**推断**：模型网关是因为 recharts 与 G6 共用的 d3 模块被归进了 G6 分组。
- **审计统计**：`document-images` 分组实际装的是 query-core、tailwind-merge、i18next、sonner 等通用依赖。
- **审计统计**：`dist/index.html` 预加载的 JS 文件里有 46 个小于 3 KB。
- **读码**：`src/pages/agent/index.tsx:46` 静态引入 webhook 面板（111 KB gzip）；`pdf-preview.tsx:17` 静态引入 PDF 高亮库，每次打开切片页都加载 pdfjs。

### 3.5 样式是一个 392 KB 的文件

- **实测**：6 套配色的亮、暗、高对比令牌全部打进同一个文件。
- **推断**：颜色输出两份是因为没有配置 `build.cssTarget`，CSS 压缩按默认的基线浏览器处理，而项目的 browserslist 下限（Chrome 111、Safari 16.4、Firefox 128）全部支持 `lab()`。需要用一次构建验证。

### 3.6 Agent 画布整体重渲染

- **读码**：19 处整 store 订阅（17 处 `useGraphStore((state) => state)`，2 处无选择器调用），分布在节点、工具栏和 hooks 里。
- **读码**：`src/pages/agent/canvas/index.tsx` 第 317–327 行的 `AgentInstanceContext` 每次渲染都传入新对象。
- **读码**：`src/pages/agent/hooks/use-watch-form-change.ts` 在表单值每次变化时写 store，输入一个字符就触发一次画布更新。
- **读码**：`form-renderer-registry.ts` 静态引入全部算子表单（48 条 import）。审计统计这个 chunk 为 448 KB、152 个文件。

### 3.7 列表与请求

- **读码**：侧栏会话列表一次取回全部会话（`src/api/conversation.ts:138`，`page_size: 0`）。
- **读码**：6 处选择器以 `page_size: 1000` 取知识库或搜索应用列表，其中一处在画布节点内（`retrieval-node.tsx:89`）。
- **读码**：每个 Tooltip 实例各挂一个 `TooltipProvider`（`src/components/ui/tooltip.tsx:100`、`:137`），全仓 56 个文件在用。
- **审计统计**：11 个手写表格，共享的 `DataTable` 只有 2 个页面使用；上传有三套实现。

## 4. 与既有裁决和账本的关系

本计划不推翻 [AI 工作台 UI 现代化方案](../design-reviews/ai-workbench-ui-plan-2026-11-23.md) §5 的裁决。

| 领域           | 2026-11-23 裁决                                        | 本计划的处理                                                       |
| -------------- | ------------------------------------------------------ | ------------------------------------------------------------------ |
| 框架与路由     | 保持；先用好 Router 7，不换 TanStack Router            | 沿用。P2 用 `route.lazy` 与 `loader`                               |
| Markdown 渲染  | x-markdown 留在门面后，与 Streamdown 做基准再定        | 沿用。P1 先隔离消息行，再用本文的流式测试做基准，见 §8 第 1 项     |
| 虚拟化         | 先 `content-visibility`，再 virtua 或 TanStack Virtual | 沿用。P1 落地，进展记在 ENG-3                                      |
| React Compiler | 试点，先覆盖对话和画布                                 | 沿用。放在 P5，在对话内核重写之后                                  |
| 图表           | 新建 SVG 原语，复杂图懒加载 echarts                    | 沿用。recharts 在 2026-11-17 删除后随模型网关重新引入，P6 再次移除 |
| 图可视化       | 知识图谱暂留 G6，思维导图迁到 xyflow                   | 沿用。P0 只把 G6 改成全部按需加载，迁移不在本计划内                |
| 动效           | motion 保持                                            | P2 把 motion 移出入口。是否整体删除不在本计划内决定                |
| Markdown 编辑  | 替换为 Lexical 内核                                    | 沿用。P6                                                           |
| 代码编辑与 PDF | Monaco 换 CodeMirror 6；替换 PDF 阅读器                | 沿用原计划，不计入本计划的工作量                                   |
| 首屏           | widget 和 share 评估独立入口                           | P2 建议落地，见 §8 第 2 项                                         |
| React 19.3 API | 用起来，`Activity` 有前置改动                          | P6 的可选项，前置条件按该方案                                      |

账本归属：

| 本计划的内容                                                                      | 进展记在               |
| --------------------------------------------------------------------------------- | ---------------------- |
| 测量脚本、路由级与全资产预算                                                      | ENG-11                 |
| 对话内核统一、七个界面迁移                                                        | ARCH-8                 |
| 长对话与列表的虚拟化                                                              | ENG-3                  |
| 巨型模块拆分与删除                                                                | ENG-12                 |
| 依赖删除与升级                                                                    | HYG-2                  |
| 线上真实用户数据                                                                  | ENG-10（不在本计划内） |
| 其余：流式渲染预算、并行启动、语言包下沉、样式拆分、画布订阅、React Compiler 推广 | ENG-13                 |

## 5. 计划

工作量是估算，口径与账本一致（1 人日约 6 小时）。“可删除”的行数来自读码审计，没有实际删过。

### P0 基线与门禁（2–3 人日）

- **测量脚本入库**：把本次的临时脚本整理进 `scripts/browser/`，与现有的 `profile-route-loads.mjs` 共用夹具和启动方式。补上本次的缺口：每项跑 5 次取中位数、记录机器信息、修复登录页绘制指标和 4 倍降速流式测试。
- **预算**：冷启动（4 个路由）、流式（短历史与长历史）、按键、路由切换各设预算，只许收紧。体积、请求数、DOM 节点数作硬门禁；时间类指标在 CI 上用宽阈值，以同机前后对比为准。
- **速赢项**（每项一两处改动）：
  - Search 思维导图抽屉、PDF 预览、webhook 面板改为按需加载。
  - 应用根部放一个 `TooltipProvider`，`Tooltip` 不再各自创建。
  - 设置 `build.cssTarget` 与 browserslist 一致，验证颜色双份输出是否消失。
  - 删除 6 个未引用的依赖（`@lexical/plain-text`、`@lexical/utils`、`@radix-ui/react-label`、`-progress`、`-scroll-area`、`-separator`），补声明 3 个已引用但未声明的包（`katex`、`@antv/g`、`@uiw/react-markdown-preview`）。
  - 修正 `data-operations-node.tsx:3` 的 lodash 整包引入。
- **验收**：脚本可重放，预算进 CI；Search 详情和模型网关的静态闭包不再包含 G6 分包。
- **状态**：已完成（2026-12-09）。前后数字与没做的部分记在[路线图](../engineering-modernization-roadmap.md) ENG-13 与 ENG-11 的同日记录。

### P1 对话内核统一重写（10–15 人日，收益最大）

- **状态**：每个会话一个外部 store，消息按 id 归一化存放。流式 chunk 先进缓冲，每帧最多写一次 store。思考内容和引用标记在 reducer 里按增量处理，不再每帧重扫全文。流式 chunk 仍不进 Query cache。
- **渲染**：消息列表只订阅 id 列表；每个消息行按 id 订阅自己的消息，传入的 props 保持稳定。流式期间只有正在生成的那一行重渲染。
- **Markdown**：按块切分并记忆化，已完成的块不再重新解析；代码高亮只处理已经闭合的代码块；引用角标在渲染时通过上下文解析，不再为每条消息新建组件类型。
- **列表**：先加 `content-visibility`，页面内查找和读屏语义不受影响；会话超过阈值后再启用虚拟化。virtua 与 TanStack Virtual 用测量脚本对比后选定，必须与现有的滚动跟随（`use-chat-scroll-follow`）兼容。
- **输入框**：与消息流解耦，不再订阅整个 Home store，输入时不触发消息列表渲染。
- **迁移顺序**：Home、Explore、Studio 预览、Search、Agent 运行、分享页与浮窗。每个界面一个可独立合并的改动，界面只保留协议适配。
- **可删除**：三份 `handleNormalizedEvent`、`RuntimeChatMessageList` 一族（含 `ThinkWrapper`、旧引用面板与角标），估算 2,500–3,000 行。
- **验收**：每个 chunk 的脚本耗时不超过 4 ms，第 2 轮与第 23 轮相差不超过 20%；第 23 轮按键 p95 不超过 40 ms；回答渲染总时长不超过流时长的 1.1 倍；各界面现有的流式与引用测试通过。
- **状态**：迁移顺序里的界面全部迁完，「可删除」一项里的旧组件已删（2026-12-10）。四项验收数字在 Home 与 Explore 上由 `profile:perf` 测得（5 轮中位数，短历史与 20 轮历史）：每 chunk 脚本耗时 Home 2.0 与 2.0 ms、Explore 2.1 与 2.1 ms（P0 完成时 Home 为 9.6 与 59.2 ms，Explore 迁移前为 6.1 与 19.1 ms）；按键 p95 Home 32 与 40 ms、Explore 32 与 32 ms；8.3 秒的回答 8.4 秒渲染完；流式期间没有超过 50 ms 的任务。Agent 会话与 Studio 预览的数字出自未入库的脚本，Search 没有每 chunk 的数字。与本节写法不同的四处：代码块仍在流式中实时高亮，但高亮在 Web Worker 里完成，颜色到达前显示纯文本；流式光标只在回答末尾显示；`content-visibility` 只在支持滚动锚定的浏览器启用，目前 Home、Explore 与 Studio 预览打开；启用它的列表里行内浮层必须走 portal（消息行会成为 `position: fixed` 后代的包含块，并裁掉行外的绘制），提示已由列表统一处理。没做的：虚拟化选型（20 轮历史下耗时不随历史增长，留到有更长会话的数据之后）、Firefox 与 Safari 的验证、Electron 里 Worker 的实测。数字、做法来源与没做的部分记在[路线图](../engineering-modernization-roadmap.md) ENG-13、ARCH-8、ENG-3、ENG-4 与 ENG-11 的同日记录。

### P2 启动与路由（8–10 人日）

- **路由**：全部路由改为 `lazy` 加 `loader`。`loader` 里用 `ensureQueryData` 或 `prefetchQuery` 发起数据请求并加载语言包，使代码、数据、语言包并行。`loader` 先判断登录态，未登录直接跳转，不发业务请求。
- **语言包**：加载移到外壳之下，切换路由时外壳不再重建。把 Home 实际用到的少量 `knowledge`、`settings` 文案抽到共享域。
- **外壳骨架**：`index.html` 内联导航栏和面板的静态骨架，颜色读现有的主题初始化脚本。
- **预取与过渡**：导航项悬停或聚焦时预取目标路由的代码和数据；切换时用顶部进度条，不再整页显示加载态；去掉 `KnowledgeDetailLayout` 这类等数据才渲染 `Outlet` 的写法。
- **入口**：`LoginPage`、`HomePage` 改为按需加载；回答渲染链、命令面板、motion 移出入口；拆开带入重依赖的桶文件。分享页与浮窗使用独立入口（2026-12-09 确认，见 §8）。
- **分包**：删除大部分手写分组，只保留少数稳定的 vendor 分组，合并小于 3 KB 的碎片；每次调整都用路由闭包统计核对。
- **可删除**：约 190 行分包配置、`withLoading` 的整页加载包装。
- **验收**：登录页首次 JS 不超过 170 KB；Home 首屏不超过 230 KB；中端档 Home 首次绘制不超过 0.8 秒；首次路由切换不超过 300 ms，接口请求在 50 ms 内发出，外壳节点保持不变。桌面壳的打包校验通过。
- **状态**：以上做法已全部实施（2026-12-10），验收七项达到五项，数字为同一台机器同一时段的 5 轮中位数。达到：中端档 Home 首次绘制 0.48 秒（画出的是静态骨架；应用内容的 LCP 为 2.3 秒，改动前 3.3 秒）；首次路由切换 185–265 ms，首个接口请求 10–33 ms（快速档；改动前约 405 ms 与 340 ms）；外壳节点保持不变（重建 4 次 → 0）；桌面壳打包校验通过。未达到：登录页首次 JS 265 KB（改动前 589 KB，门槛 170 KB）；Home 首屏 JS 427 KB 加 CSS 48 KB（改动前 651 KB 加 46 KB，门槛 230 KB）。与本节写法不同的三处：数据请求用 `queryClient.query()` 发起，不用 `ensureQueryData` 或 `prefetchQuery`；外壳先于页面代码渲染，页面未到时主区留空并显示顶部进度条；「合并小于 3 KB 的碎片」只对图标做了，打包器的小分包内联实测后没有采用（字节多 5–12%，Home 晚约 0.5 秒可用）。遗留：Search 与 Agent 的首屏请求数、模型供应商页的切换下载量高于改动前，这四项预算在 2026-12-11 经 owner 确认按新实测重定；Agent 中端档阻塞时间 1,143 → 1,588 ms，页面可用时刻不变；中端档下没有预热的页面首个接口请求为 90–179 ms；170 KB 与 230 KB 两个门槛要靠 P6 的依赖收敛。2026-12-24 首屏瘦身后，Home 首屏 JS 加 CSS 为 426,568 B，其中入口闭包 246,973 B，已超过 230 KB，这个门槛按现在的定义达不到；建议改为 400 KB，待 owner 决定。数字、做法来源与没做的部分记在[路线图](../engineering-modernization-roadmap.md) ENG-13、ENG-11 与 ENG-4 的同日记录。

### P3 样式与静态资源（4–5 人日）

- **样式**：首屏只带默认配色和用户当前配色，其余配色按需加载，由主题初始化脚本在首次绘制前注入，避免闪烁。六套配色、高对比和自定义配色都保留。
- **颜色回退**：按 P0 的验证结果去掉重复的颜色输出。
- **字体**：预加载拉丁子集，其余字重按需。
- **图片**：24 个大 SVG 按显示尺寸转成 AVIF 或 WebP，画面不变；`header-art.ts` 的 base64 改为按需加载的资源文件。
- **验收**：首屏样式解码后不超过 200 KB；`dist/assets` 不超过 6 MB；明暗主题和六套配色截图对比无差异。
- **状态**：以上做法已全部实施（2026-12-11）。验收三项：首屏样式按基线的口径（Home 冷启动）为 199 KB（改动前 314 KB），登录页 194 KB，达到；Search、Agent、分享页与浮窗另带页面样式，为 217–237 KB，高于 200 KB。`dist/assets` 为 4.79 MB（改动前 32.36 MB），达到。改动前后两个构建在六套配色加自定义、明暗、高对比下各拍 160 张截图逐像素比对，差异不超过 10 个像素、幅度 1/255，同一构建加载两次也有同样的差异，属渲染抖动，达到。与本节写法不同的四处：「用户当前配色」不随首屏样式表下发，而是把它的样式文本缓存在本机，由主题初始化脚本在首次绘制前装上，不发请求；没有缓存的那一次（升级后第一次打开且用的不是默认配色，或清过站点数据）首帧骨架是默认配色，应用渲染时换成自己的配色。图片只转 WebP，没有用 AVIF：浏览器下限里的 Edge 111–120 不支持。大 SVG 实际转了 32 张（24 是其中大于 300 KB 的张数）。「颜色回退」在 P0 已经去掉（`build.cssTarget`），这次没有可再去的：剩下的 4.3 KB 是 Tailwind 自带的 `color-mix` 与 `@property` 回退，`@tailwindcss/vite` 没有开关。字体方面，两种字体都是可变字体，每个子集一个文件，本来就按 `unicode-range` 按需取，这次加的是拉丁子集的预加载。Home 离 200 KB 只有 1 KB 余量；同日随后把排版插件的 `.prose` 规则移到了 Markdown 分包，首屏样式降到 Home 180 KB、登录页 175 KB，做法与比对见路线图 ENG-13 同日的第二条记录；预算见 ENG-4 与 ENG-11。

### P4 画布、表格与表单（8–10 人日）

- **画布**：19 处整 store 订阅改为选择器；`AgentInstanceContext` 的值保持稳定；表单到 store 的同步加防抖；连线悬停不再改写整个 `edges`。
- **算子表单**：按算子类型按需加载。工具表单存在两套实现，合并为 schema 驱动的一套，估算可删约 3,000 行。
- **表格与列表**：11 个手写表格并入 `DataTable`，行组件记忆化；侧栏会话列表分页加虚拟化；`page_size: 1000` 的选择器改为服务端搜索。
- **上传**：三套上传实现合为一套，估算可删约 2,300 行中的大部分。
- **验收**：中端档 Agent 画布最大内容绘制不超过 2.5 秒、主线程阻塞不超过 1 秒；画布内输入时只有当前节点重渲染。
- **状态**：画布项已实施（2026-12-24），节点表单整体改为打开时才加载，没有按算子类型再拆；表单到 store 的同步没有加防抖，输入每步 9.6 ms，已在一帧之内，防抖反而要处理关闭面板时的未写入内容。表格与列表、上传、工具表单合并未做。中端档 Agent 画布最大内容绘制 2.47 秒、主线程阻塞 490 ms（5 轮中位数），余量很小。细节与未验证项见[路线图](../engineering-modernization-roadmap.md) ENG-13 同日记录。

### P5 React Compiler（4–6 人日）

- 在对话内核和外壳稳定后按目录启用，先对话与布局，再画布，最后其余页面。每个目录启用前后用测量脚本对比，没有收益或出现回归就不启用。
- 启用的目录里删除已被编译器覆盖的手写 `useMemo`、`useCallback`、`memo`。
- 接入方式以安装时 `@vitejs/plugin-react` 的 README 为准；本仓已在 2026-10-02 清零 Hooks 7 的诊断，具备前置条件。
- **验收**：启用目录的测试全部通过；流式与按键指标不回退。

### P6 依赖收敛与升级（3–5 人日）

- **删除**：recharts（2 个图表文件，改为 SVG 原语）、`@uiw/react-md-editor`（1 处，换成 Lexical 内核）、lodash（36 个文件，全部在 `src/pages/agent`，换成原生写法或局部小函数）。
- **升级**：mermaid 12；motion 若保留则升 15；其余补丁和次版本按批升级，每批跑完整测试。
- **可选**：`Activity` 保留首页滚动位置和画布视口，`ViewTransition` 做主区切换，前置改动按 11-23 方案 §5。
- **验收**：`npm ls` 无冲突，完整测试与构建通过，预算只收紧不放宽。

## 6. 目标与验收门槛

基线为 §2 的实测值，除注明外均为中端档。

| 指标                            | 基线        | 目标                | 降幅          |
| ------------------------------- | ----------- | ------------------- | ------------- |
| 登录页首次 JS                   | 661 KB      | ≤ 170 KB            | 74%           |
| Home 首屏 JS 加 CSS（gzip）     | 701 KB      | ≤ 230 KB            | 67%           |
| Search 详情首次 JS              | 1,148 KB    | ≤ 330 KB            | 71%           |
| Agent 画布首次 JS               | 1,167 KB    | ≤ 450 KB            | 61%           |
| 分享页与浮窗首屏                | 约 811 KB   | ≤ 250 KB            | 69%           |
| Home 首次绘制                   | 3.7 s       | ≤ 0.8 s             | 78%           |
| Home 最大内容绘制               | 3.7 s       | ≤ 1.3 s，冲刺 1.1 s | 65%，冲刺 70% |
| Home 主线程阻塞                 | 1.53 s      | ≤ 0.3 s             | 80%           |
| Agent 画布最大内容绘制          | 7.7 s       | ≤ 2.5 s             | 68%           |
| Agent 画布主线程阻塞            | 4.3 s       | ≤ 1.0 s             | 77%           |
| 每个 chunk 的脚本耗时，第 2 轮  | 15.1 ms     | ≤ 4 ms              | 73%           |
| 每个 chunk 的脚本耗时，第 23 轮 | 99.4 ms     | ≤ 4 ms              | 96%           |
| 回答渲染总时长，第 23 轮        | 43.8 s      | ≤ 9.1 s             | 79%           |
| 按键耗时 p95，第 23 轮          | 440 ms      | ≤ 40 ms             | 91%           |
| DOM 节点数，23 轮对话           | 24,155      | ≤ 4,000             | 83%           |
| JS 堆，23 轮对话                | 142 MB      | ≤ 60 MB             | 58%           |
| 首次路由切换                    | 0.69–1.27 s | ≤ 0.3 s             | 57%–76%       |
| 路由切换后首个接口请求          | 最慢 1.05 s | ≤ 50 ms             | —             |
| 首屏样式（解码后）              | 424 KB      | ≤ 200 KB            | 53%           |
| `dist/assets`                   | 34 MB       | ≤ 6 MB              | 82%           |

流式、按键、首次绘制、主线程阻塞在 70% 以上；体积在 61%–74%；最大内容绘制在 65%–68%。这些目标是按各项原因能去掉的量估出来的，没有经过实现验证，每个阶段结束后用测量脚本复核并修订。

## 7. 排期与依赖

- **顺序**：P0 最先。P1（对话）与 P2（启动与路由）改动的文件基本不重叠，可以两条线并行。P3、P4 随后。P5 必须在 P1 之后，避免编译即将删除的代码。P6 的删除项可随对应阶段穿插。
- **人力**：两人并行约 5–7 周（估算）。
- **合并方式**：每个阶段拆成可独立合并的改动，每个改动附测量脚本的前后数字；预算只在数字下降后收紧。文件体积基线随拆分与删除同步收紧。
- **风险**：
  - 对话内核牵涉七个界面的协议差异，按界面逐个迁移，旧实现在全部迁完前保留。
  - x-markdown 绑定了 A2UI 卡片和净化策略，更换引擎的成本高于渲染本身。
  - 虚拟化会影响页面内查找、读屏的 `role="log"` 语义和滚动跟随，所以先用 `content-visibility`。
  - `loader` 要与登录守卫、401 处理和语言作用域一致；分享页与浮窗的嵌入合同见 [Runtime · Embed](../agent-guidance/runtime.md#embed)。
  - 独立入口和内联骨架要通过桌面壳的打包校验。
  - 配色按需加载不能出现首次绘制闪烁。

## 8. 待确认事项

三项已在 2026-12-09 由 owner 确认，结论写在每项末尾。

1. **Markdown 引擎。** 11-23 方案 §5 的裁决是保留 x-markdown，先做基准、有卡顿再换。建议在 P1 的头两天，用流式测试对比“x-markdown 加自研按块切分”和 Streamdown 在无标题长回答上的每 chunk 耗时，用数字决定。默认保留 x-markdown。**结论：先做基准再定。** 基准已在 2026-12-09 做完（独立页面、3 轮、每 chunk 脚本耗时，依次为 6.7k 字符无标题、18.5k 字符无标题、带标题三种回答）：x-markdown 整篇解析 4.35、8.83、2.01 ms；x-markdown 按块切分 1.49、2.27、2.07 ms；Streamdown 1.24、2.16、1.72 ms。按块切分后差距为 0.1–0.35 ms，保留 x-markdown；切分方法取自 Streamdown 的 `parseMarkdownIntoBlocks`。
2. **分享页与浮窗独立入口。** 建议做。iframe 首屏可以从约 811 KB 降到 250 KB 以内，代价是多维护两个入口和一份打包校验。**结论：做，排在 P2。**
3. **删除 recharts 后图表自绘。** 建议做。只有 `sparkline.tsx` 和 `time-series-chart.tsx` 两个文件、三处使用，与 11-23 方案“新建 SVG 原语”的裁决一致。**结论：到 P6 再定，在那之前保留 recharts。**

另外，本计划排入账本的哪一波，由 owner 决定。

## 9. 没有验证的

- 所有时间数字来自一台台式机上的单次测量，不代表真实用户设备。
- 接口是夹具，没有真实后端、检索和模型延迟；流式的 chunk 大小和间隔是设定值。
- 体积按本机 `vite preview` 的压缩结果统计。部署层的 Brotli、HTTP/2 和缓存配置不在本仓库，没有评估。
- CPU 降速 4 倍下的流式测试没有数据。
- 没有测 Electron 桌面端，也没有测 Firefox 和 Safari。
- 线上没有真实用户性能数据（ENG-10 未开始），目标达成后仍需线上数据确认。
- 标为“推断”和“审计统计”的条目没有逐项测量；可删除的行数和人日都是估算。

## 附录 A：测量方法

§2 的数字来自一份没有入库的临时脚本，参数如下。2026-12-09 起脚本已整理为 `npm run profile:perf`（`scripts/browser/perf-harness.mjs`），之后的前后对比都用它；它与下面的做法有四处不同，所以流式和按键的数字不能与 §2 直接相减：

- 每个场景跑多轮，报告中位数、最小值和最大值，并记录机器、浏览器和提交。
- 补历史的 20 轮改为整段一帧送达，只有被测量的两轮按 25 ms 一帧流式输出；历史长度与 DOM 规模不变（第 23 轮仍是 24,155 个节点）。
- 等待回答结束改为每 100 ms 查一次完成标记。原先每帧在整个对话里做文本搜索，这部分开销计入了长历史的脚本时间。
- 按键延迟按每次按键取最慢的一个事件；Event Timing 不记录 16 ms 以下的事件，这类按键按 0 计。原先只统计被记录到的事件。

- **环境**：Playwright 驱动本机 Chrome（`channel: 'chrome'`），headless；`vite preview` 监听 `127.0.0.1`；每条路由新建 context，先安装 `installWorkspaceFixtures`。
- **中端档**：CDP `Emulation.setCPUThrottlingRate` 设为 4；`Network.emulateNetworkConditions` 设为下行 9 Mbps、上行 1.5 Mbps、延迟 60 ms。
- **冷启动**：路由为 `/auth/login`、`/home`、`/search/fixture-search`、`/agent/profile-agent`。首次绘制与最大内容绘制取自 `PerformanceObserver`；主线程阻塞为各长任务超过 50 ms 部分之和；请求数与体积取自 ResourceTiming；脚本、布局、样式耗时与堆取自 CDP `Performance.getMetrics`。
- **流式**：页面内包装 `fetch`，对补全请求返回定时的 SSE 流：4 节、共 6,586 字符的 Markdown（含标题、列表、表格和代码块），每 25 ms 发 20 个字符，共 331 帧，末尾带终帧和完成帧。选中夹具应用 Research assistant，第 1 轮预热，第 2 轮测量，再以无间隔方式补 20 轮，第 23 轮测量。帧间隔取自 `requestAnimationFrame`。
- **按键**：在输入框以 40 ms 间隔输入 35 个字符，读取 Event Timing 的 `duration`（含到下一帧绘制，粒度 8 ms）。
- **路由切换**：从 `/home` 出发，用 `pushState` 加 `popstate` 依次进入各路由；400 ms 内没有新资源和 DOM 变化视为稳定；记录新增 JS 与 CSS 请求、首个 `/v1/` 请求的发出时间和外壳节点是否保留。
- **构建与闭包**：`npm run build`、`npm run check:bundle-size`、`npm run profile:routes`。

## 参考

- [React Compiler 与 Vite 8、plugin-react 6 的接入](https://recca0120.github.io/en/2026/04/14/react-compiler-vite-v6/)
- [Oxc：React Compiler 支持](https://oxc.rs/blog/2026-08-18-react-compiler-support)
- [@vitejs/plugin-react README](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react/README.md)
- [Streamdown：按块记忆化](https://streamdown.ai/docs/memoization)
- [AI SDK：带记忆化的 Markdown 对话](https://ai-sdk.dev/cookbook/next/markdown-chatbot-with-memoization.md)
- [TanStack Virtual：对话列表指南](https://tanstack.com/virtual/latest/docs/chat)
- [virtua](https://npmjs.com/package/virtua)
- [TanStack Router：外部数据加载](https://tanstack.com/router/latest/docs/framework/react/guide/external-data-loading)

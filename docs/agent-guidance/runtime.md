# 运行时与安全专题规则

仅在修改对应能力时读取相关节。下述 MCP 确认要求约束产品交互，不要求编码助手为已授权的本地编辑或检查重复询问。

## Data

### API 层（强制）

- 普通 HTTP 走 `src/api/client.ts` 的共享 `APIClient`（鉴权头、超时、重试、错误信封）。SSE 等需要原始 `Response` 的请求由领域 API/传输适配负责，复用鉴权与错误处理，交给 `src/lib/streaming/` 解析。页面、组件、store 不新增直接 `fetch`/`axios`，不为绕过客户端而新建传输层。
- 一个领域一个文件（`src/api/agent.ts`、`knowledge.ts`…）。新端点加进对应领域文件，**不得**内联在 hook 或组件里。
- 错误统一抛类型化 `APIError`（status / code / message / details），不要再包一层临时错误对象；UI 按 `APIError.code`/`status` 分支。
- 信封顶层的分页总数用 opt-in 的 `withEnvelope: true`（`ApiEnvelope`）取回，不要发第二个请求。
- **Query key factory 强制**：每个领域暴露 `<domain>Keys` 工厂（`datasourceKeys.list()`、`datasourceKeys.detail(id)`），所有 `queryKey` / `invalidateQueries` 统一走工厂。**禁止**在组件里手写数组字面量 query key。

### 状态管理

| 类别            | 工具                      | 位置                                 |
| --------------- | ------------------------- | ------------------------------------ |
| 服务器状态      | TanStack Query            | `src/hooks/use-*-request.ts`         |
| UI / 客户端状态 | Zustand                   | `src/stores/*`                       |
| 流式 chunks     | 局部 ref / store 临时字段 | 组件或 store（**不进 Query cache**） |
| 表单状态        | react-hook-form + zod     | 组件局部                             |

服务器数据通过领域 Query hook 加载，不能 `useEffect` 手写加载或持久化到 localStorage；仅持久化 UI 偏好。

Zustand selector 卫生（React 19）：**禁止 selector 返回新对象字面量**，会触发 `getSnapshot` 死循环。用 `useShallow` 或拆成原子 selector。

### 错误处理

路由树由两层无 `path` 的边界兜底，叶子路由不重复声明：

- 根分支声明共享 `ErrorFallback`，只负责工作台外壳之外的失败（Layout 自身、登录页、分享页与浮窗），渲染全屏恢复页。
- `Layout` 下的全部工作台页面再包一层无 `path` 的分支，声明 `PageErrorFallback`：页面的 render / loader / lazy import 错误在主任务区内恢复，导航轨和二级面板保留；下一次导航清除错误。产品化 404 也放在这一层的 `*`，登录后在外壳内显示，未登录时由 `AuthGuard` 带着原地址转去登录。

```tsx
{
  errorElement: <ErrorFallback />,
  middleware: [localeMiddleware],
  element: <RouteDocument><NavigationProgress /><RoutePreloader /><ShellLocaleBoundary /></RouteDocument>,
  children: [
    { element: <RouteLocaleBoundary />, children: standaloneRoutes },
    {
      path: '/',
      ...lazyPage(() => import('@/components/layout/Layout'), 'Layout'),
      children: [
        {
          errorElement: <PageErrorFallback />,
          element: <RouteLocaleBoundary />,
          hydrateFallbackElement: <PagePending />,
          loader: routeLoader(workbenchData),
          children: [...workbenchRoutes, { path: '*', element: <NotFoundPage placement="surface" /> }],
        },
      ],
    },
  ],
}
```

### 路由加载

页面、工作台外壳和登录页都是懒加载路由，入口只留路由表和根 provider。新增或修改路由时：

- 路由用 `lazyPage(load, name, data?)`（`src/lib/route-loading.tsx`）声明，不写 `withLoading`、`React.lazy` 包装或整页加载态。导航期间旧页面保留，由 `NavigationProgress` 显示顶部进度条。`lazy` 必须是函数形式：React Router 加载对象形式（`lazy: { Component, loader }`）时会逐项清空这个对象，而它与路由表共享，之后的预取和第二个 router 都拿不到加载函数。
- 页面首屏请求写在同目录的 `*-route-data.ts`，导出 `RoutePrefetch`，用 `prime(queryClient, xxxQueryOptions(...))` 发起。loader 立即返回，**不 await 数据**；页面仍通过 Query hook 读取。未登录时 loader 不发业务请求，跳转由 `AuthGuard` 负责。
- loader 和 hook 必须共用同一个 `queryOptions` 工厂与分页常量，key 才会一致。新增预取要在 `src/lib/__tests__/route-data-keys.test.tsx` 加一行对照。
- 被 loader 预取的查询不要用 `staleTime: 0`：数据在页面挂载前到达时，hook 会再请求一次。需要“每次打开都刷新”时给几秒的新鲜期。
- 语言包由根路由的 `localeMiddleware` 与页面代码并行加载；`ShellLocaleBoundary` 在外壳之上只管常驻域（`SHELL_NAMESPACES`），`RouteLocaleBoundary` 在外壳之下管页面域，切换页面时外壳不重建。页面用到的域登记在 `src/locales/route-locales.ts`。
- 未登录访问工作台地址时，`getAppRouter()` 在创建路由器前把地址换成登录页（`startSignedOutVisitAtSignIn`，回跳地址放在 `location.state.from`，与 `AuthGuard` 的格式相同）。React Router 在中间件运行之前就会请求匹配路由的懒加载代码，等 `AuthGuard` 渲染后再跳转，外壳和页面的代码已经下载。登录后退出等会话内的跳转仍由 `AuthGuard` 负责。
- 首次访问工作台时先渲染外壳：`mountApplication` 等的是 `whenRouterCanRender`，外壳代码到达即渲染，页面区由 `Layout` 下那层无 `path` 分支的 `hydrateFallbackElement`（`PagePending`，同一条顶部进度条）占位，页面代码到达后只替换页面区，外壳节点不重建。这依赖 React Router 初始化前的渲染规则：占位路由之上的路由必须已有代码且**没有 `loader`**，所以外壳的首屏请求挂在占位那一层而不是 `Layout` 路由上；给 `Layout` 路由或根路由加 `loader` 会让首次渲染退回到等全部代码。没有外壳的页面（登录页）仍等页面完整后渲染。
- 首屏请求的顺序是有意安排的：路由器在入口求值后的下一个任务里创建（`mountApplication` 的 `nextTask`），外壳语言包的请求因此排在路由文件之前；`getAppRouter()` 先用 `requestRouteData` 请求数据模块，`lazyPage` 也先请求数据模块再请求页面代码。HTTP/1.1 每次只发 6 个请求，顺序错了首次渲染和首个接口请求都会排到页面全部文件之后（实测中端档 Agent 页外壳晚出约 2 秒）。不要把路由器的创建挪回入口的同步代码里。
- 链接的预取由 `RoutePreloader` 在文档层统一处理（悬停或聚焦 100 ms、触摸、页面加载完成后逐个预取一级导航 `[data-primary-navigation]` 里各分区的代码和语言包），页面不需要自己加 `onMouseEnter`。分区内部的标签页和列表链接只在悬停或聚焦时预取，它们可能指向图谱、编辑器一类的重页面。推测性的预热用 `whenSettled`（`src/lib/idle.ts`）：文档加载完成、连续 1 秒没有资源结束、主线程空闲后才执行，不设超时；主线程空闲不代表页面加载完成，页面等自己的代码和数据时主线程同样空闲，此时预热会与它们抢连接。只需要让出主线程的任务用 `whenIdle`。两者留下的 `idle-work` 标记供性能脚本区分首屏请求和空闲预取。
- `index.html` 内联的静态外壳骨架由 `public/theme-init.js` 按登录态和路径打开（`data-boot`），尺寸和令牌要跟 `src/components/layout/app-shell.tsx` 保持一致；改外壳布局时同步改骨架。

路由元数据写在 `handle`：`routeMeta(section, title)`（`components/layout/route-meta.ts`），子路由继承父路由未写的字段。`useRouteMeta()` 据此给出工作台分区（导航高亮与二级面板，未声明时回退到路径前缀规则）；`RouteDocument` 用 React 19 的 `<title>` 输出“<实体> · <页面> · {brandName}”，页面用 `usePageEntityTitle(name)` 提供实体名；切换页面（不含查询参数变化、不含首次加载）时由 sr-only 的 `aria-live` 区域播报页面名，并在页面没有自行放置焦点时把焦点移到 h1。页面标题文案集中在常驻加载的 `layout.pageTitles`，新增路由要同时补中英文。

应用根节点必须保留共享 `ErrorBoundary`，覆盖路由 provider 之外的渲染失败。React / Router 捕获回调在 ENG-10 脱敏遥测落地前不得输出原始 Error；接入遥测后也只允许固定分类、route、release 与 trace ID。

Mutation 错误归属通过 `MutationErrorFeedback` 明确标注：`Global` 由 QueryClient 用 `sonner` 给统一反馈，`Local` 由调用面呈现可恢复错误，`Silent` 仅用于预期取消或确实无需提示的后台动作。新增或修改的用户反馈必须映射为固定、已国际化的安全文案，**禁止**渲染或拼接原始 `error.message`、`details`、响应体或 mutation variables；存量违规按 ENG-3 的 mutation UX 棘轮持续清退。除非用户必须现场恢复状态，否则不用 dialog 阻塞错误反馈。

## Streaming

### AI 流式 UI（强制）

流式是产品核心（聊天、Agent 运行时、日志工作台、结构化输出）。规则：

1. **流式 chunk 不进 Query cache**。用 Zustand 临时字段或 `useRef` 缓冲；流结束后再 `queryClient.setQueryData` 写回。
2. **订阅与任务生命周期分开**。每条连接有明确的 `AbortController` 所有者；页面卸载或订阅 key 改变时清理旧订阅。`abort` 只证明本地连接终止；用户“停止任务”应走已有后端取消合同并确认结果，不能据此把服务端任务标成已取消。持久 Run/跨页面 owner 的生命周期依实际后端能力处理，详见 [平台合同](../client-platform/CONTRACTS.md)。
3. **SSE 用 `eventsource-parser`**，不要手写 `\n\n` 拆分。
4. **重连 / 续传**：服务端支持 `Last-Event-ID` 时续传；否则在 store 里把流标记为 `interrupted`，前端给出"重试"入口，**不要静默重发**。
5. **生成式 UI**：结构化输出与 tool-call payload 走 `src/pages/agent/operators/`、`pages/agent/adapters/` 的注册表。新节点渲染器加在那里，**不要**在页面组件里 switch case。
6. **Suspense 边界**仅用于*首屏*加载。流式进度归 store/UI，不写在 suspending fallback 里。
7. **可访问性**：流式文字容器加 `aria-live="polite"`、流式期间 `aria-busy="true"`；流式期间**禁止**抢焦点。
8. **Token / 成本统计**：归口在 `lib/agent/` 聚合器，不在组件里现算。

新增 SSE 消费面复用 `src/lib/streaming/`（`readSSEStream`、`assertSSEResponse`、类型化 envelope、answer reducer），不手写解码/解析循环。见 [流式运行时设计](../streaming-runtime-design.md)。

### Tool Calling 与结构化输出

- JSON Schema 是唯一真相源。Schema → 表单/渲染走 `jsonjoy-builder` / `schema-editor` / `pages/agent/features/form-sheet/`。
- Tool-call 请求/响应 shape 在 `types/agent.ts`，**不在页面里重新定义**。
- 部分输出走相同渲染器注册表；缺失字段渲染为骨架，不渲染为错误。
- MCP 工具集成走 `src/components/mcp/`、`src/pages/mcp-servers/`、`src/hooks/use-mcp-request.ts`。**任何有副作用的 MCP 工具调用都必须在 UI 上做二次确认**。

## Embed

### Agent Share / Widget 嵌入

agent share 表面（`src/pages/agent/share/` 及相关运行时组件）通过 iframe 外嵌。修改时：

- 主题统一走 `scoped-theme.tsx`，**不得**用全局 CSS override。
- 跨域消息使用类型化 `postMessage` envelope，新事件扩展类型映射，不使用 untyped 消息。当前发送入口见 `src/pages/agent/share/widget.tsx` 与 `widget-shell.tsx`；不要假设存在独立的 `lib/agent/embed/` 模块。
- 外部展示的附件必须走已有的代理/下载链路，**不得**直接给内部 blob 存储 URL。
- Widget bundle 必须懒加载重型依赖（Lexical、Monaco、mermaid、pdf-highlighter）。合并前用 `npm run build` 与 `npm run check:bundle-size` 校核体积（Share、Widget 各有预算）。
- 分享页和浮窗是独立的 HTML 文档与入口：`agent/share/index.html`、`chats/widget/index.html` 对应 `src/entrypoints/share.tsx`、`widget.tsx`，由 `mountEmbeddedPage` 挂载，只带该页面、Query、提示和语言包，不带工作台、命令面板和登录会话启动。清单在 `scripts/vite/embedded-documents.mjs`，新增外嵌文档要同时改这里、`src/entrypoints/embedded-document.ts` 和 Desktop 的 `OMITTED_RENDERER_DOCUMENTS`。
- 部署时静态服务器要把 `/agent/share`、`/chats/widget` 指到各自目录的 `index.html`（nginx 的 `try_files $uri $uri/ /index.html` 即可）。服务器仍返回应用文档时，`src/main.tsx` 会改挂同一个页面，功能不变但要多下载应用入口。应用内路由遇到这两个地址用 `redirectDocument` 离开当前文档。Desktop 包不带这两个文档，`app://bundle/agent/share` 走 `index.html` 回退。

## Security

### 安全与隐私

#### 模型输出是不可信输入（强制）

LLM 产出或工具返回的一切 —— 文本、markdown、HTML、代码、URL、tool-call 参数 —— 都按攻击者可控对待（默认存在 prompt injection）。可静态检查的子集已由 `error` 级 lint 规则强制：`security/no-unsafe-iframe-sandbox`、`security/no-target-blank-without-rel`、`security/no-raw-dangerously-set-inner-html`、`security/no-imperative-html`、`security/no-sensitive-data-in-console`，以及核心 `no-eval` / `no-new-func` / `no-script-url`（见 `eslint-rules/`）：

- 模型产出的 HTML 全部走 DOMPurify；应用内 HTML 渲染统一走唯一出口 `SafeHtml`（`@/components/ui/safe-html`，内部 DOMPurify；标签/属性白名单经 `options` 传入，请提为模块级常量）—— 裸 `dangerouslySetInnerHTML` 会被 `security/no-raw-dangerously-set-inner-html` 拒绝（仅放行 `SafeHtml` 自身实现及 `__html` 值为 `sanitize(...)` 调用字面量的形式）。完整 HTML 文档/artifact 在**沙箱 iframe** 渲染（`allow-scripts` 与 `allow-same-origin` 不得同时开启），**禁止**注入应用 DOM。
- 模型/工具输出里的链接：仅放行 `http(s):`/`mailto:` 协议（拒绝 `javascript:`、`data:`），渲染加 `target="_blank" rel="noopener noreferrer"`。
- 禁止用非空 `innerHTML` / `outerHTML`、`insertAdjacentHTML` 或 `document.write*` 绕过 React / `SafeHtml`；仅允许 `innerHTML = ''` 清空第三方预览容器。
- **禁止** `eval` / `new Function` / 动态 import 模型生成的代码。代码 artifact 仅作展示（Shiki/Monaco），执行只能发生在沙箱 iframe 内。
- Tool-call 参数与结果走结构化查看器（注册表渲染器、JSON viewer）渲染，**不得**按原始 HTML 渲染。

#### 通用

- 用户输入流入 URL 参数、query string、innerHTML 时，必须在边界编码/净化
- **禁止**把对话内容、prompt、tool 输出写入 localStorage。仅持久化 UI 偏好
- 敏感字段（API key、token）UI 里掩码，**不写日志**、**不发第三方**
- Trace ID 可写日志；prompt 内容不可
- 浏览器侧环境变量必须 `VITE_*` 前缀；**不得**内联密钥

### 环境变量与配置

- 每个 `VITE_*` 变量必须在引入它的同一个 PR 里登记进 `.env.example`，并给安全的占位/默认值。`.env.local` / `.env.production` 不得带真实密钥提交。
- 功能开关沿用既有 `VITE_ENABLE_*` 命名（`VITE_ENABLE_AGENT_EMBED` 等），在模块边界/constants 层统一读取，不要在组件里散落 `import.meta.env`。
- 任何机密（API key、签名密钥）只能在服务端 —— `VITE_*` 变量天然是公开的。

## Client Platform

### Client Platform（强制）

- Web 仍是唯一生产产品并保持独立构建。`desktop/` 已有 `CLP-DESK0` 安全壳，`CLP-DX1` 增加 `src/entrypoints`、`src/platform`、Desktop Workbench 与固定命令桥；这些仍是非发布态内部体验基础。它尚无桌面原生认证、Shared `RunClient`、durable Run、自动更新、本地 PTY/MCP/Rust Host，也未完成 Windows 打包/签名实测；不得称为已发布桌面客户端。
- 开始任何 Shared Client、桌面壳、运行协议、更新/签名或本地能力工作前，先读 [平台入口](../client-platform/README.md)；架构/进程边界读 `ARCHITECTURE.md`，协议读 `CONTRACTS.md`，阶段规划读 `ROADMAP.md`，依赖/构建读 `VERSION_BASELINE.md`，发布/安全验收读 `TESTING_SECURITY.md`，无需每次通读全部。
- MVP 顺序固定为：Web 正确性与认证 → 云端 durable Run Service v2 → Web/Desktop Shared Client → Electron stable 薄壳 → 发布质量；Rust Host 只属于 MVP 后 Beta，不得作为桌面 MVP 隐藏前置。
- Renderer 继续是唯一产品 UI，禁止导入 `electron`、`node:*` 或 Host transport；Web/Desktop 只在 `src/entrypoints` 组合，页面只消费 `src/platform` 的 `PlatformPort`。DX1 仅实现 `capabilities` 与固定命令源；`auth/openExternal/downloads/notifications/updates/runs` 必须等待对应合同，不得加空实现。
- Shared `RunClient` 固定为 `createRun/getRun/subscribe/cancelRun/submitInteraction`。远程 Run API/事件 schema 的唯一真源在 MultiRAG 后端；本仓只消费生成物/fixture 和链接，不复制一份手写 schema。
- 精确版本快照只维护在 `docs/client-platform/VERSION_BASELINE.md`；长期正文只写受支持 stable 通道。当前 Vite 8 不降级，也不采用不兼容的 electron-vite stable 或 prerelease；main/preload 使用独立构建与 staging 边界。

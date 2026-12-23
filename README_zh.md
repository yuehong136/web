<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./.github/assets/readme/hero-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="./.github/assets/readme/hero-light.svg">
    <img src="./.github/assets/readme/hero-light.svg" alt="Multi-RAG 将文档检索、智能体与应用连接起来。" width="100%">
  </picture>
</p>

<a id="multi-rag-frontend"></a>

<h1 align="center">Multi-RAG Web</h1>

<p align="center">
  <strong>点开 AI 回答里的引用，核对文档原文。</strong><br>
  MultiRAG 的浏览器工作区，面向维护知识库、搭建对话应用和调试智能体工作流的团队。
</p>

<p align="center">
  <a href="./README.md">English</a> · <strong>简体中文</strong>
</p>

<p align="center">
  <a href="#walkthrough">核对引用</a> ·
  <a href="#quick-start">本地启动</a> ·
  <a href="#agents">搭建智能体</a><br>
  <a href="#deployment">部署</a> ·
  <a href="#development">开发</a> ·
  <a href="#documentation">文档</a> ·
  <a href="#contributing">贡献</a>
</p>

<a id="walkthrough"></a>

## 用三行文本核对引用

**直连本机 MultiRAG API 应该用哪个端口？** 启动说明里有三个端口。用这个问题，看看助手能否分清它们各自的用途。

登录团队工作区，或先[在本机启动 Web](#quick-start)。账号需要有创建知识库和对话应用的权限。先在「设置 → 模型提供商」确认有可用的嵌入模型和聊天模型。

### 1. 上传一份说明

将下面三行保存为 `web-ports.txt`。

```text
浏览器访问 Web 用 5173。
示例 API 地址用 8000。
直连 MultiRAG API 用 8123。
```

进入「知识库」（`/knowledge`）。首次使用时选「上传文件」，已有知识库时选「创建知识库」。命名为 `WebSetup`，选择中文和嵌入模型，点击「创建并添加文档」。

上传文件时开启「创建时解析」。在「文档」中等到状态变为「已完成」且分块数大于零。点击文件名，检查分块里的 `8123` 是否仍和「直连 MultiRAG API」出现在一起。

### 2. 检查检索命中

在同一知识库打开「检索测试」（`/knowledge/:id/search`），输入上面的问题，点击「开始检索」。找到来自 `web-ports.txt` 的结果，打开「详情 → 原文」。相似度反映片段与问题的匹配程度，具体该用哪个端口还要看原文。

### 3. 在工作室核对引用

1. 打开「工作室」（`/studio`）。首次使用时选「新建对话应用」，已有应用时选「新建项目 → 对话应用」。填写应用名称和描述。
2. 选择聊天模型。在「知识来源 → 添加知识库」中选中 `WebSetup`，展开「知识增强」，保持「显示来源」开启。
3. 保存应用，开始新的「试聊」。再问一次相同的问题，并要求附上引用。点开回答旁的引用，核对文件名和原文。

**怎样才算核对成功？** 回答应给出 `8123`，引用应指向 `web-ports.txt` 里说明直连端口的那一行。若界面显示「未引用」，说明服务端返回了检索片段，但回答没有引用它们。

现在回到「首页」（`/home`），输入 `@`，在「应用」中选择刚保存的对话应用。再问一句 **“我们的预发布环境用哪个端口？”** 这份说明没有给出答案。如果助手报出了端口号，看看它引用的原文能否支持这一结论。

<details>
<summary><strong>回答有误时，先查哪里？</strong></summary>

- **没有分块**。检查解析状态和日志。若任务尚未启动，点击「开始解析」。后端需要有运行中的 worker 和可用的嵌入模型。
- **有分块但没有命中**。确认文档已开启检索。先清除文档范围和元数据筛选再试，必要时再降低相似度阈值。
- **检索命中但回答没有引用**。在「试聊 → 运行详情」中核对「知识库数量」和「返回引用」。检查应用自己的检索设置和「显示来源」，保存后重新试聊。

</details>

<details>
<summary><strong>查看工作室编辑器和试聊的明暗主题</strong></summary>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/acceptance/studio-editor-refinement-20261007/06-preview-zh-dark.jpg">
  <source media="(prefers-color-scheme: light)" srcset="./docs/acceptance/studio-editor-refinement-20261007/03-preview-light.jpg">
  <img src="./docs/acceptance/studio-editor-refinement-20261007/03-preview-light.jpg" alt="工作室左侧为应用指令，右侧为数据分析示例的试聊" width="100%">
</picture>

截图来自 [2026 年 10 月 7 日的工作室验收记录](./docs/acceptance/studio-editor-refinement-20261007.md)，使用的是另一个数据分析示例。当前界面布局已有调整。

</details>

<a id="quick-start"></a>
<a id="快速开始"></a>

## 本地启动 Web

本仓库启动 React 客户端。MultiRAG 后端负责存储、解析、索引和模型调用。请向管理员获取账号和 API 地址。有后端仓库访问权限时，也可按[部署指南](https://github.com/yuehong136/MultiRAG/blob/main/README.md#self-hosting)自行搭建。

### 1. 准备环境

建议使用 **Node.js 24.x** 和 [**npm 11.9.0**](./package.json)。[CI](./.github/workflows/ci.yml) 通过 [`.nvmrc`](./.nvmrc) 选择 Node 24。为满足[锁文件中 `jsdom` 的要求](./package-lock.json)，请在 24 系列中选择 **24.15 或更高版本**。

用 `git clone https://github.com/yuehong136/web` 克隆仓库，然后执行以下命令。

```bash
cd web
npm ci
cp .env.example .env.local
```

`npm ci` 会在 `postinstall` 阶段应用[依赖补丁](./patches/)。如果禁用了安装脚本，启动 Web 前先运行 `npx patch-package`。

### 2. 连接后端

在 `.env.local` 中填写 API 根地址，末尾省略斜杠、`/v1` 和 `/api/v1`。直连本机默认的 MultiRAG 服务时，用下面这行替换原来的 API 地址配置。

`VITE_API_BASE_URL=http://127.0.0.1:8123`

[`.env.example`](./.env.example) 和 [Web 的回退地址](./src/constants/index.ts)都是 `http://localhost:8000`。只有 API 或代理确实监听该端口时才保留它。直连本机时可打开 [ping 接口](http://127.0.0.1:8123/api/v1/system/ping)，看到 `pong` 只说明 API 可达。

**所有 `VITE_*` 值都应视为公开信息。** 模型提供商密钥留在服务端。登录 Web 无需将 RAG API 密钥写入前端构建配置。

### 3. 打开工作空间

```bash
npm run dev
```

打开 [localhost:5173](http://localhost:5173) 或 Vite 打印的地址。登录页显示的名称是 **Cairvo**。登录后即可[用三个端口核对引用](#walkthrough)。修改 `.env.local` 后重启 Vite。

局域网联调可用 `npm run dev:host` 监听所有网卡。后端地址需要能从另一台设备的浏览器访问。

<a id="capabilities"></a>
<a id="核心能力"></a>
<a id="agents"></a>

## 搭建技术支持智能体

在「智能体」（`/agents`）中新建一个智能体，在画布（`/agent/:id`）上依次连接这四个节点。

**开始 → 知识检索 → 智能体 → 回复消息**

1. 在「知识检索」中选择 `WebSetup`，查询变量保留 `{sys.query}`。
2. 在「智能体」节点选择模型。用变量选择器把问题和检索节点的 `formalized_content` 放入提示词，请模型在证据不足时明确说明。
3. 在「回复消息」中插入智能体节点的 `content` 输出。用端口问题运行草稿，查看记录下来的步骤，核对模型收到的片段和返回的内容。

在「版本与发布」中对比节点和连线，也可以从支持复制的历史版本创建私有副本。[编辑器运行草稿](./src/pages/agent/runtime-contract.md)。验证发布版本时，选择「发布运行」并新建会话。已有会话沿用创建时的快照。

[分享与嵌入](./src/pages/agent/share/README.md)有独立的访问设置。保存浮窗选项会写入草稿，发布才会生成发布版本。生成分享链接还需要配置系统令牌。请妥善保管生成的链接和嵌入代码。

### 工作区的其他工具

- 在「智能体」中创建「流水线」，解析文档并写入知识库。在「搜索」（`/search`）中搭建搜索应用。
- 在「连接器」（`/settings/mcp`）中发现和测试 MCP 工具。在[技能库](./docs/skills-ui.md)（`/skills`）中浏览可复用的技能包和文件。
- 在「记忆库」（`/memory`）中核查来源。后端支持时，可在提交前[预览更正](./docs/memory-revisions.md)。
- 在 `/images` 中生成图片，再把它作为 `/videos` 中短片的首帧。可用能力和费用取决于配置的提供商。

<a id="deployment"></a>

## 构建与部署

**构建前**设置目标环境的公开服务地址。如果部署后仍指向 `localhost`，浏览器就会请求访问者自己的电脑。地址变化后需要重新构建。

```bash
npm run build
npm run preview
```

`build` 依次执行 `tsc -b` 和 `vite build`。用 `preview` 在本机预览构建结果。部署时把 `dist/` 托管在站点根目录，排除 `*.map` 和可能生成的 `stats.html`。

- 在 SPA 回退规则之前，将 `/api/` 和 `/v1/` 请求转发到 MultiRAG。保留流式响应，确保浏览器可以访问配置的 API 地址。
- 为 `/agent/share` 和 `/chats/widget` 提供各自的[分享页和浮窗入口](./scripts/vite/embedded-documents.mjs)。应用路由回退到 `index.html`。部署后直接刷新 `/knowledge`，再检查一次流式回答。

<details>
<summary><strong>管理服务、WebSocket 和技能库配置</strong></summary>

- [Vite 开发代理](./vite.config.ts)把 `/admin-api` 转发到 API 所在主机的 `8130` 端口。[生产构建的管理客户端](./src/api/admin.ts)读取 `VITE_ADMIN_API_BASE_URL`，未设置时按 `8130` 推导。
- `VITE_WS_BASE_URL` 的示例值是 `ws://localhost:8000`。聊天流通过 HTTP 的服务器发送事件（SSE）传输。
- `VITE_SKILLS_API_PROTOCOL` 默认选择 `multirag-assets-v1`，也可设为 `ragflow-skills-v1`。请显式匹配[后端协议](./src/api/skill-protocol.ts)，不会自动回退。

</details>

<a id="development"></a>

## 开发指南

### 技术栈

Web 客户端以 React 19、TypeScript 7 和 Vite 8 构建。TanStack Query 管理服务端数据，Zustand 管理界面状态，流式片段留在 Query 缓存之外。[`package.json`](./package.json) 中的浏览器目标为 Chrome 和 Edge 111+、Firefox 128+、Safari 16.4+。

### 常用命令

- `npm run lint` 检查应用源码。
- `npm run test:unit` 运行源码和工具的单元测试。
- `npm run test:ci` 校验测试清单，运行源码、工具和桌面端测试。
- `npm run build:themes` 重新生成主题 CSS 和设计令牌。
- `npm run build:analyze` 执行生产构建并生成体积分析图。
- `npm run check:bundle-size` 在构建后检查体积预算。

`npm run build` 包含完整的 Web 类型检查。安装 Chromium 后，运行 `npm run test:browser:production`，用模拟的 HTTP 和 SSE 响应检查这份构建产物中的工作区。准备步骤及专项检查见[验证矩阵](./docs/agent-guidance/verification.md#scope)。

### 目录导览

- 查页面逻辑时，从[路由](./src/lib/router.tsx)找到[页面](./src/pages/)，再看[查询 Hook](./src/hooks/) 和[领域 API](./src/api/)。
- 追踪回答来源时，先看[流式处理](./src/lib/streaming/)和[消息渲染](./src/components/chat/message-parts.tsx)，再看[如何区分检索命中和实际引用](./src/components/chat/source-strip.tsx)。
- [共享组件](./src/components/)、[多语言资源](./src/locales/)和[主题令牌](./src/themes/)分别维护。

<a id="desktop-preview"></a>

## 桌面预览

[Electron 桌面壳](./desktop/README.md)复用 Web 渲染层，增加了工作台、原生菜单和沙箱中的预加载桥接层。目前仅供**内部预览**，尚不包含桌面原生认证、持久化运行恢复、自动更新和经过验证的 Windows 分发。详见 [Client Platform 路线图](./docs/client-platform/README.md)。

<a id="documentation"></a>

## 文档导航

多数工程指南使用中文。

- **知识库** · [解析与 GraphRAG](./src/pages/knowledge/settings/README.md) · [元数据](./src/pages/knowledge/metadata/README.md)
- **应用与智能体** · [工作室设置](./src/pages/studio/create-app/README.md) · [Agent 运行方式](./src/pages/agent/runtime-contract.md) · [分享](./src/pages/agent/share/README.md)
- **Cairvo Studio** · [创作平台](./src/pages/creative/README.md) · [三维动作编辑](./src/pages/creative/P10A.md) · [Windows 接手与后续计划](./src/pages/creative/CONTINUE.md)
- **工程** · [路线图](./docs/engineering-modernization-roadmap.md) · [前端专题](./docs/agent-guidance/frontend.md) · [运行时与安全](./docs/agent-guidance/runtime.md) · [主题开发](./src/themes/development-guide.md) · [团队手册](./AI前端技术栈开发规范.md)

<a id="contributing"></a>

## 参与贡献

欢迎提交 [Issue](https://github.com/yuehong136/web/issues) 或 [Pull Request](https://github.com/yuehong136/web/pulls)。先读 [`AGENTS.md`](./AGENTS.md)，保持改动聚焦，使用 Conventional Commits。产品文案同步更新中英文。请列出实际运行的检查和尚未验证的行为，界面改动附明暗主题截图。

<a id="license"></a>

## 许可证

[Apache License 2.0](./LICENSE) · [master 分支 CI](https://github.com/yuehong136/web/actions/workflows/ci.yml)

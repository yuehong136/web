# AGENTS.md

MultiRAG 的 Web 前端：React + TypeScript + Vite 单页应用，同一套界面还供分享页、嵌入浮窗和 Electron 壳使用。后端在独立仓库 MultiRAG，接口合同以后端仓为准。

这是各编码工具共用的规则入口，[CLAUDE.md](CLAUDE.md) 只导入本文件。这里写每次任务都用得上、又难以从代码看出来的内容，其余按[任务索引](#按任务读取)取用。修改规则前先读[维护说明](docs/agent-guidance/maintaining.md)。

## 命令

- `npm run dev` 启动开发服务（端口 5173）。`npm run build` 包含全量类型检查。没有 `test`、`format`、`typecheck` 脚本，完整测试入口是 `npm run test:ci`。
- 只跑一个测试文件时，先看它导入哪个 runner，用错会直接失败：
  - `src/` 下导入 `vitest`：`npx vitest run <文件>`
  - `src/` 下导入 `node:test`：`npx tsx --tsconfig tsconfig.app.json --import ./scripts/node-test-register.mjs --test <文件>`
  - `desktop/`：`npx tsx --test <文件>`
  - `scripts/`、`eslint-rules/`：`node --test <文件>`
- 检查单个文件用 `npx eslint <文件>`。其他检查按[验证矩阵](docs/agent-guidance/verification.md#scope)选择。

## 容易踩错的地方

- **目录名和产品名对不上。** Cairvo Studio（路由 `/creative`，提交 scope 为 `studio`）的代码在 `src/pages/creative/`。`src/pages/studio/` 是应用搭建。绘画和视频分别在 `src/pages/images/`、`src/pages/videos/`。
- **改文案会牵动韩语。** 韩语缺少的 key 会自动回退英文，但每个域的翻译数和回退数都登记在 `src/locales/ko-KR/status.ts`（`creative` 域在 `creative-status.ts`）。增删 key 后要更新计数，再跑 `npx vitest run src/locales/__tests__/korean.test.ts`。
- **生成物不手改。** `src/themes/` 下的 `*.generated.*` 和 `schemes/*.css` 由 `npm run build:themes` 生成，`translation-contracts.generated.ts` 由 `npm run i18n:types` 生成。
- **新文档可能不会进入提交。** `.gitignore` 默认忽略 `docs/*` 和所有 `*.html`，新增时要在其中加例外，再用 `git status` 确认。
- **有三份文档各超过 500 KB**：[工程路线图](docs/engineering-modernization-roadmap.md)和 `docs/design-reviews/` 下的两份审计。按条目 ID 或标题搜索，再按行号读局部。单行可能有几千字，不要整份打开。
- **工作区常有多个会话同时改动。** 保留不属于本任务的修改，只暂存自己的文件。提交钩子可能带进别人刚改的已跟踪文件，提交后用 `git show --stat HEAD` 核对。
- **性能优化不能削弱动效和交互。** 调整代码的加载时机，不要为了省体积换成更简单的动画。

## 代码约定

lint 已经拦截原始色值、手写动效时长、直接引入 antd、裸 HTML 注入和跨平台边界导入，规则见 [eslint.config.js](eslint.config.js)。下面是 lint 管不到的部分：

- 内部引用用 `@/`。新文件用命名导出，组件文件 `kebab-case.tsx`，hook 文件 `use-*.ts`。遗留页面已有的默认导出和 PascalCase 文件名保持不变。
- 新源文件不超过 600 行，[基线](scripts/file-size-baseline.json)里的文件不得增长。拆分后只收紧基线，不用 `lint:file-size:update` 放宽。
- UI 依次复用 `src/components/ui/`、`patterns/`、`page-templates/`，业务编排留在 `src/pages/` 或 feature 容器。改共享组件的默认行为前先查调用方。
- 图标默认用 `lucide-react`，厂商标识用 `ProviderLogo`，视觉语义用设计令牌。
- 界面文案走 i18n，中英同步。模型输出、用户内容和协议字段不翻译。
- 请求写进 `src/api/` 的领域文件，普通请求用共享 `APIClient`，流式请求用领域传输和共享 SSE 解析。
- 服务器状态归 TanStack Query，UI 状态归 Zustand。流式 chunk 不进 Query cache，本地只持久化 UI 偏好。
- 模型和工具输出按不可信输入处理：HTML 用 `SafeHtml` 或沙箱 iframe。密钥只留服务端，不记录 prompt、凭证或工具的敏感内容。

## 范围与完成

- 授权范围内的本地编辑、检查、构建和相关修复连续做完，不逐步确认。缺少的信息会改变目标，或下一步不可逆、影响外部时才询问。修改代码的请求不包含部署、发布和生产数据变更的授权。
- 只改任务需要的内容，不顺手重构或全仓格式化。发现无关问题写进结果说明。
- 完成的标准是目标已实现、受影响的检查已通过、本次引入的失败已修复。UI 改动要看过实际渲染和受影响的交互。纯文档改动只需核对链接、路径和命令，不跑构建和业务测试。
- 改变关键行为时补针对性的回归测试，已有覆盖足够则不重复添加。
- 最后说明改了什么、实际跑过什么、还有什么没验证。没有运行的检查不能写成已通过。
- 提交用 Conventional Commits。PR 写实际验证结果，UI 改动附明暗主题截图。不用 `build:docker` 绕过类型错误，用户没有明确要求时不用 `--no-verify`。

## 按任务读取

命中条件时只读对应的节。目录里有 `README.md` 或合同文档的（例如 `src/pages/creative/`、`src/pages/agent/`、`src/pages/knowledge/settings/`），改动前先读它，再按其中的链接找到对应功能的说明。

- 模块拆分、命名：[Frontend · Organization](docs/agent-guidance/frontend.md#organization)
- 页面、共享组件、样式、图表、无障碍：[Frontend · UI](docs/agent-guidance/frontend.md#ui)，令牌实现见[主题开发指南](src/themes/development-guide.md)
- 文案、语言切换、分享页和浮窗的语言：[Frontend · i18n](docs/agent-guidance/frontend.md#i18n)
- API、Query、store、mutation 反馈、路由加载与错误：[Runtime · Data](docs/agent-guidance/runtime.md#data)
- 聊天与 Agent 流、结构化输出、MCP：[Runtime · Streaming](docs/agent-guidance/runtime.md#streaming)
- iframe、分享页、浮窗、附件对外展示：[Runtime · Embed](docs/agent-guidance/runtime.md#embed) 和 [Security](docs/agent-guidance/runtime.md#security)
- HTML、链接、错误渲染、隐私、环境变量：[Runtime · Security](docs/agent-guidance/runtime.md#security)
- 共享客户端、桌面壳、Run 协议：[Runtime · Client Platform](docs/agent-guidance/runtime.md#client-platform)
- 测试、构建、依赖、CI、提交：[验证与构建](docs/agent-guidance/verification.md)
- 渠道（`src/pages/settings/channels/` 及其 API、hook、文案）：[Channel 设计](docs/channel-frontend-design.md)。接口合同和任务账本是后端仓的 `docs/channel-program/CONTRACT.md`、`PROGRESS.md`，提交用 `channel` scope 并标注 ARCH 和 CHN 两个 ID
- 完成 SEC、ARCH、ENG、HYG 条目，或查 Agent 能力的历史依据：在[工程路线图](docs/engineering-modernization-roadmap.md)按 ID 查找，完成后同时更新排序总表和条目自身的状态记录
- 需要规则的理由或产品示例：[团队手册](AI前端技术栈开发规范.md)

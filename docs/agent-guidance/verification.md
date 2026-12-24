# 验证与构建

按变更影响选择检查。命令以 `package.json`、CI 以 `.github/workflows/ci.yml` 为准。

## Scope

选择覆盖本次影响面的检查，多个范围取并集。局部源码改动可先对相关文件运行 ESLint 和所属测试 lane；类型、导出、依赖或构建配置变化运行 `npm run build`，源文件增删或大小变化运行 `npm run lint:file-size`。跨模块改动、提交前或无法判断影响面时运行 `npm run lint` 与相关完整门禁。纯文档不触发源码门禁；CI 仍执行完整检查。

| 变更                                            | 验证                                                                                                                                                                     |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 纯 Markdown / 指令 / 注释，不改变运行行为       | diff、本地链接/锚点、引用路径、命令存在性、规则引用一致性；无需业务测试                                                                                                  |
| API 端点、信封、归一化                          | `npm run test:api`；覆盖路由/错误/响应合同                                                                                                                               |
| Agent serializer / adapter / operator           | `npm run lint:typed`、`npm run typecheck:agent-strict`、`npm run test:agent-t1`；其他 Agent 严格目录的类型变更也跑 strict 检查                                           |
| SSE / chunk reducer                             | `npm run test:streaming` 及受影响消费面的测试                                                                                                                            |
| 设计令牌 / 调色板 / 生成器                      | `npm run build:themes`，核对生成物；`npm run test:design-tokens`；提交生成物                                                                                             |
| Agent / Agents / Layout 用户可见文案            | `npm run lint:i18n-agent`（全源码新增 UI 文案棘轮），所改表面的中英切换；语言服务 / share locale 验收见 frontend 的 i18n 节                                              |
| 增删任何界面文案 key                            | `npx vitest run src/locales/__tests__/korean.test.ts`（韩语计数）、`npm run lint:i18n-agent`、`npm run check:i18n-types`（有漂移则重新生成）                             |
| 产品能力、mutation 反馈、路由恢复               | `npm run test:product-ui` 及所改行为对应测试；专项脚本不一定包含全部测试，检查实际覆盖                                                                                   |
| HTML / 链接 / 净化 / 安全规则                   | `npm run test:security` 及受影响渲染器回归                                                                                                                               |
| Web/Desktop composition、PlatformPort、命令系统 | `npm run test:client-platform`                                                                                                                                           |
| Desktop main/preload、协议、打包边界            | `npm run lint:desktop`、`npm run desktop:typecheck`、`npm run test:desktop`；构建链路改动再顺序跑 Web build → `desktop:build` → `desktop:stage` → `desktop:verify:stage` |
| 重型依赖、懒加载、widget、bundle 配置           | Web build 后 `npm run check:chunk-cycles`、`check:css-layers`、`check:bundle-size`；需要定位时用 `npm run build:analyze`，`stats.html` 与 `.map` 不进入公开部署包        |
| 首屏加载、路由切换、对话流式渲染的性能          | Web build 后 `npm run profile:perf`，再 `npm run check:perf-budget`；口径与预算规则见命令节末的说明                                                                      |
| 增删/移动测试文件、runner、inventory、CI        | `npm run verify:test-inventory`、`npm run test:ci`；依赖/工具链改动覆盖其影响的构建与测试                                                                                |

UI 变更检查明暗主题、键盘交互及受影响流程。新增或改变 serializer、adapter、registry、parser、纯工具、流式 reducer、API 合同时，补足稳定外部行为的回归覆盖；重命名、注释等无行为变化或已有充分覆盖时，不为满足文件触碰规则新增重复测试。流式合并逻辑用 fixture，不依赖真实网络。

本地检查失败后，修复本次引入的问题并重跑受影响检查；已有/无关失败记录原因，不顺手扩成无关修复。只有代码、环境或风险变化才扩大或重复验证。

### AI 界面怎样验收

- 先确认[浏览器夹具](../../scripts/browser/workspace-fixtures.mjs)与当前模型、应用、权限和流事件合同相符。成功路径要真的走到可提交状态。验证误发送时，先证明合法提交能产生一次请求，再证明编辑、选来源、切语言和输入法确认不会多发。
- 结合[工作区交互](../../scripts/browser/workspace-paths.mjs)与[普通 HTTP 检查](../../scripts/browser/verify-http-home.mjs)，对比操作前后的草稿、请求次数、面板资源、焦点与可见错误。按影响覆盖窄屏、键盘、断流和失败恢复。模拟组合事件与实际输入法、缩窄视口与浏览器缩放分别记录。
- 用[工作区控件检查](../../scripts/browser/workspace-controls.mjs)验证模型选择、命令范围、键盘返回与引用固定预览。再按改动补查编辑侧栏里嵌套选择器的 Esc 顺序、窄屏搜索过滤、知识库零命中后修改范围，以及分享表单取消后不会误发。直接操作最终按钮或链接，单独给图标派发事件可能漏掉真实遮挡。
- 改动懒加载、Worker 或依赖预构建时，在独立安装、没有 Vite 缓存的副本上运行 `npm run test:browser`。第一次收到代码块时，检查高亮、草稿和成果面板能否同时保留。若页面突然回到首页，检查开发服务器日志里是否有新增依赖触发的整页刷新。热缓存会掩盖这类故障。
- 先运行 `npm run build`，再用 `npm run test:browser:production` 测这份产物。检查结果中的场景列表、页面错误、截图和实际断言。受控 HTTP/SSE 可以证明浏览器如何处理给定响应。真实检索质量、工具效果和远端取消另行验证。
- 快速排查性能可用 `npm run profile:perf -- --runs 1 --profiles fast,mid` 和 `npm run check:perf-budget -- --time report`。单轮只能筛查问题，时间指标在这里仅报告。性能对比要固定数据、设备与场景，多轮查看中位数和波动。保留原有预算与场景工作量，避免让缺失模型、空列表或提前返回造成假改善。

## Toolchain

- `tsc` 使用 TypeScript 7 原生编译器；`typescript` npm alias 保留官方 TS 6 Compiler API 给 ESLint 等消费者，`tsc6` 可用于兼容性诊断。具体 alias/版本以 package/lock 为准。不要把 Compiler API 消费者改成导入 native 包，也不要因它们的 peer 需求恢复旧版构建编译器。

- 测试使用 `tsx --test` / Node test / Vitest；不引入 Jest，不顺手迁移存量 runner。单个文件的运行命令见 [AGENTS.md](../../AGENTS.md#命令)，lane 由文件位置和它导入的 runner 决定。测试放对应 `__tests__/`；API 合同在 `src/api/__tests__/`。
- `package.json` 的脚本需要环境变量时用 `node scripts/run-with-env.mjs 变量=值 命令`。npm 在 Windows 上用 cmd.exe 执行脚本，不认 `变量=值 命令` 的写法。
- 新增测试必须被 `verify:test-inventory` 归到唯一正式 lane 并进入 `test:ci`；仅加进专项脚本不够。lane 为 `source-node`、`source-vitest`、`desktop-node`、`tooling-node`。
- `patch-package` 在 postinstall 执行，补丁失效要修补丁，不能通过删除补丁绕过。npm 11+ 默认阻止依赖包的安装脚本，但仍执行根项目 postinstall；用 `--ignore-scripts` 安装后须手动运行 `npx patch-package`。补丁必须可重复运行（第二次显示已应用）：只新增行的 hunk 总能再次套用，需改动一行原文作为锚点。
- Vite 使用 Rolldown/Oxc。生产拆包配置为 `build.rolldownOptions.output.codeSplitting.groups`；不恢复 Rollup `manualChunks`，不为桌面构建降级 Vite 8。预构建/压缩优先使用 `rolldownOptions` / `oxc`，临时兼容需有第三方插件不兼容证据。
- Tailwind 使用原生 Vite 插件与 CSS 配置；`build:themes` 同时生成语义工具类映射，格式化后产物应无漂移。独立样式的 `@apply` 使用 `@reference`，不引入旧 PostCSS 或 JavaScript Tailwind 配置。样式编译合同进入 source-node lane，并配合明暗主题、焦点和实际交互验收。

## 命令

```bash
npm run dev          # Vite 开发服务器，默认仅本机访问，端口 5173
npm run dev:host     # 绑定 0.0.0.0，用于局域网联调
npm run build        # tsc -b && vite build
npm run build:analyze # 生成 dist/stats.html bundle treemap（不部署）
npm run lint         # eslint src
npm run lint:all     # eslint .
npm run lint:typed   # type-aware lint，先覆盖 Agent 关键目录
npm run lint:i18n-agent # AST 扫描新增中英 UI 文案、全源码翻译 key 引用及 catalog 质量增量
node scripts/check-agent-i18n-hardcoded.mjs --all --catalogs-only # 全量 key/插值/复数/空译文
node scripts/check-agent-i18n-hardcoded.mjs --base <sha> --head HEAD # 检查已提交改动
npm run typecheck:agent-strict # Agent 关键目录严格类型检查
npm run build:themes # 修改种子或角色后重新生成 src/themes/schemes/*.css、scheme-sheets.generated.ts 与 token-values.generated.ts
npm run build:docker # 不跑 tsc -b 的 vite build（仅 Docker 镜像构建用 — 不得用来绕过类型错误）
npm run preview      # 预览生产构建
npm run verify:test-inventory # 校验所有 test/spec 文件都有唯一正式测试 lane
npm run test:unit    # 运行 src 与 tooling 的全部 Node/Vitest 单元测试
npm run test:ci      # CI 正式测试入口：inventory + src/tooling/desktop 全量测试
npm run test:browser # 独立启动 Vite 与 Chromium，执行受控 HTTP/SSE 工作区检查
npm run test:browser:production # 使用已有 dist，需先另行运行 npm run build
npm run profile:routes # build 后统计首次访问的静态 JS/CSS 闭包：入口、Login/Home/Search/Agent（含工作台外壳）、分享页与浮窗
npm run test:agent-t1 # tsx 跑 node --test：agent serializer + adapter
npm run test:design-tokens # tsx 跑 node --test：设计令牌工具（调色板、token 取值）
npm run test:streaming # tsx 跑 node --test：共享流式运行时（SSE transport + chunk 合并 reducer）
npm run test:api     # tsx 跑 node --test：API 层契约（路由、信封、归一化）
npm run test:product-ui # 产品能力、Search 导出、路由恢复与 mutation ownership 合同
npm run test:client-platform # Web/Desktop composition、PlatformPort 与命令系统合同
npm run test:security # 安全 lint 规则 + Toast DOM 注入边界回归
npm run lint:desktop # 检查 Electron main/preload、协议与构建脚本
npm run desktop:typecheck # 分别类型检查 Electron main 与 preload project
npm run test:desktop # 桌面壳 main/preload/协议/打包合同测试
npm run desktop:build # Rolldown 独立生成 main ESM 与 sandbox preload CJS
npm run desktop:stage # 从 Web/main/preload 显式 allowlist 组装 staging app
npm run desktop:verify:stage # 验证 staging allowlist、manifest 和敏感文件排除
npm run lint:file-size # 文件体积棘轮：超标文件不得膨胀（基线：scripts/file-size-baseline.json）
npm run lint:file-size:update # 偿还债务（行数下降）后收紧基线（禁止用来放宽）
npm run check:chunk-cycles # build 后运行：chunk 之间不得互相静态引用（这类产物只在生产构建里加载失败）
npm run check:css-layers # build 后运行：每个 HTML 文档按链接顺序读到的样式层顺序须与 src/styles/layer-order.css 一致
npm run check:bundle-size # Bundle 预算门禁，build 后运行：JS 总量、入口、各界面首屏闭包 gzip 与样式解码后字节数、最大 chunk、dist/assets 总量（预算：scripts/bundle-size-budget.json）
npm run profile:perf # build 后用受控夹具测冷启动、路由切换、流式回答、大画布交互，多轮取中位数
npm run check:perf-budget # 运行时性能预算门禁，profile:perf 后运行（预算：scripts/perf-budget.json）
```

**注意**：没有裸 `test`、`format` 或 `typecheck` 脚本。正式测试门禁是 `npm run test:ci`；它先校验 inventory，再按 runner 自动执行全部 `src/`、`scripts/`、`eslint-rules/` 与 `desktop/` 测试。`test:unit` 运行不含 Desktop 的单元测试，原有 `test:agent-t1`、`test:api` 等脚本继续作为局部快速反馈入口。全量类型检查由 `npm run build` 完成；Agent 关键目录补充跑 `npm run typecheck:agent-strict`，桌面壳使用 `npm run desktop:typecheck`。格式化通过 Prettier + lint-staged 作用于 staged 文件，**不要做全仓格式化**。测试运行时为 `tsx --test` / Node test / Vitest，**不要引入 Jest**。

工作区浏览器检查独立于上述单元测试 lane：用 `npx playwright install chromium` 准备浏览器；本机 macOS 默认使用已安装 Chrome，也可通过 Node 工具环境 `BROWSER_CHANNEL` 选择。检查器拥有临时端口、浏览器和合成会话，结束后清理进程，证据写到忽略目录 `output/playwright/round2/browser/`。CI 在 Web build 后对生产产物执行并上传 trace/截图；这是 fixture 证据，不证明真实登录、provider、worker 或服务端取消。路由闭包把 JS/CSS 与仅被引用的图片/字体分开，实际传输另看冷启动网络记录，不把总 raw 或单入口 gzip 当首页成本。

运行时性能测量（`profile:perf`）用同一套受控夹具和 `BROWSER_CHANNEL`，对生产产物测冷启动（登录、Home、Search、Agent 画布，快速档与中端档）、路由切换和流式回答（短历史与 20 轮历史，Home 与 Explore 各测一遍，Explore 的指标名为 `stream.explore.*`）和大画布交互（81 个节点的 Agent 画布：拖动节点、悬停连线、在节点表单里输入，指标名为 `canvas.*`，取每一步的脚本耗时），每个场景跑多轮，报告写到 `output/playwright/round2/perf/perf-report.json`，含每个指标的中位数与范围、机器、浏览器和提交。预算在 `scripts/perf-budget.json`，分两类：`hard`（字节数、请求数、DOM 节点数）同一构建在任何机器上一致，超出即失败；`time` 与机器有关，只在同一台机器上做前后对比时强制，CI 以 `--time report` 只列出。预算只下调，调整记在路线图 ENG-11。它测的是夹具下的前端成本，不含后端、模型和真实网络。冷启动的 `jsKB`、`jsRequests`、`cssKB`、`cssRequests`、`tbtMs`、`maxTaskMs` 只计首屏：应用在页面加载完成后才开始空闲预热，开始时留下 `idle-work` 标记（`src/lib/idle.ts`），此后才请求的脚本（对话视图、一级导航各分区的预取）另记为 `jsIdleKB`、`jsIdleRequests`，样式另记为 `cssIdleKB`，此后才开始的长任务另记为 `tbtIdleMs`。这四项随读数时刻预热到第几个分区而变，只供参考，不设预算。`cssKB` 是传输体积，`cssDecodedKB` 是首屏样式解码后的体积（浏览器要解析的量）；`fontRequests` 与 `fontKB` 是首屏请求的字体文件，多出一个就说明预加载或 `unicode-range` 变了；`layoutShift` 是布局偏移的累计值，只报告。路由切换场景等预热结束（已有 `idle-work` 标记且 1.5 秒内没有新的资源请求，最多等 15 秒）才开始切换，所以每一轮切的都是同一批已预热的分区；预热过的分区 `assetKB` 与 `assetRequests` 为 0，没预热的（设置页、搜索详情、知识库文档页）才有下载量。首次绘制现在是 `index.html` 的静态骨架，`fcpMs` 不再代表应用可用；端到端的可比指标是 `readyMs` 和 `lcpMs`。`domNodes` 只数 `<body>` 内的节点：每个懒加载分包会在 `<head>` 里加一条 `modulepreload`，它不参与布局和样式计算。分享页与浮窗不在这套夹具里，它们的首屏体积由 `check:bundle-size` 的 Share、Widget 预算把关。定位用的选项不进预算：`--stream-surfaces home` 只测一个界面的流式回答，`--answer plain` 流式一份没有标题的同长度回答，`--dist <目录>` 测指定产物（例如未压缩构建），`--cpu-profile <目录>` 为每个被测流式回合和按键探针各存一份 CPU 采样（采样会拖慢页面，这类运行不作基线）。

**提交钩子**：`.husky/pre-commit` 运行 lint-staged（Prettier 与 ESLint）。任务运行期间内容发生变化的已跟踪文件会被它一并暂存，哪怕该文件原本没有暂存：它靠这一步收进格式化结果，分不出改动来自任务还是别的会话。多个会话共用工作区时，提交后用 `git show --stat HEAD` 核对文件清单。Windows 下钩子给 lint-staged 传 `--max-arg-length 6000`：cmd.exe 的命令行上限是 8,191 字符，lint-staged 按这个长度切分文件列表时没有计入 cmd 包装、工具全路径和每个文件的转义引号，列表长度接近上限的提交会以“命令行太长”失败。“钩子只暂存交给它的文件”由 `scripts/__tests__/commit-hook-staging.test.mjs` 覆盖：tinyexec 1.4.0 之前逐块解码子进程输出，含非 ASCII 文本的未暂存文件会被带进无关提交。

**CI**：`.github/workflows/ci.yml` 在每次 push/PR 到 `master` 时通过 `test:ci` 执行完整测试 inventory，并运行现有 lint、Web/Agent/Desktop typecheck、Web build、Bundle budget、运行时性能预算（单轮快速档，时间指标只列出）、Desktop build/stage/verify 门禁。这些桌面门禁只验证跨平台源码/合同/构建/staging，不代表 Windows 打包、签名或安装包 E2E 已通过。CI 使用完整 Git 历史和显式 base/head 检查已提交的新增文案与 catalog 质量；本地 `lint:i18n-agent` 检查 HEAD 到工作区（包含未跟踪文件），干净工作区不能替代提交范围检查。pre-commit hook 只跑 lint-staged；推送前仍需本地跑相关门禁 —— **没有实际运行就不得声称通过**。

# Cairvo Studio · Web 接手指南

**2026-12-23 UTC，当前已实现到 P10A。** 打开 `/creative`，选择自己的项目进入三维片场。`/studio` 是应用搭建。旧画图和视频分别在 `/images` 与 `/videos`。请先读 [Web 规则](../../../AGENTS.md)、[项目总览](README.md)与[双镜操作指南](P10A.md)。

两仓独立推送。请同时打开 MultiRAG 仓中的以下文件。路径从后端仓根目录算起，避免依赖两仓在磁盘上的相对位置。

| 需要了解                                                      | MultiRAG 中的文件                                                                  |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| 绘画一期至 3.3B、Studio P0 至 P10A、P8 分项、后续 P10B 至 P13 | `docs/creative-studio/ROADMAP.md`                                                  |
| Windows 与 Claude Code、WSL 2、权限、模型和复验               | `docs/creative-studio/WINDOWS-HANDOFF.md`                                          |
| 合并前的本地候选及迁移分叉                                    | `docs/creative-studio/INTEGRATION-20261223.md`                                     |
| 三维运行与证据                                                | `docs/creative-studio/P9.md`、`P9-EVIDENCE.md`、`P10A.md`、`P10A-EVIDENCE.md`      |
| 统一技能与对话                                                | `docs/skills/CONTRACT.md`、`docs/skills/PROGRESS.md`、`docs/creative-studio/P8.md` |

## Windows 上先确认组合

交接前 Web 在 `master`，MultiRAG 在 `main`。合并人可能已改名。对照两个仓库各自确认已推送的完整 SHA。Web 的 P10A 最后源码为 `b1a6751b`，操作指南为 `79fda740`。MultiRAG 对应 `1fa29d695` 和 `37852eabf`。有压缩合并时核对实际文件和行为。

- [角色样本](../../assets/creative/lan-1.glb)与后端 `api/media/lan/lan-1.glb` 的 SHA-256 均为 `85d32a80cdf3f35c09e657d19e76a9ea401c34b8bf18ff30e8775915b2dbfeef`。这是练习角色。新环境要单独配置项目、角色、Skill 空间及正式引擎。
- 已提交的是代码、内置样本、测试和文档。私人项目、上次的登录态、模型注册、手动导出的样片、外部权重和沙箱环境需另行准备。没有原项目也能在可用的测试账户里选「动作 → 动作库 → 拾星 · 双镜练习」做本地预设回归。
- Windows 原生适合先检查 Web。完整三维链路优先在 WSL 2 的 Linux 文件系统中独立检出两仓，重建依赖。不得跨系统共用 `node_modules`、`.venv` 或引擎目录。若使用 Claude Code，在 Web 根执行 `claude --add-dir ../multirag`，请它显式读取两仓的 `AGENTS.md`。目录名按本机调整。

在新的 Web 工作区执行。Node 版本以 [`.nvmrc`](../../../.nvmrc)、[package.json](../../../package.json)和锁文件为准。上次验证用 Node 24.22.3、npm 11.9.0。`npm ci` 会重建该检出的依赖目录。Windows PowerShell 也可直接调用 `npm.cmd` 和 `npx.cmd`。

```sh
git status --short --branch
git log -1 --format="%H %s"
node --version
npm --version
npm ci
npx --no-install vitest run src/pages/creative
npm run test:api
npm run test:product-ui
npm run build
```

按[本机配置](../../../README_zh.md)确认 `.env.local`。若 API 监听本机 8123，使用 `VITE_API_BASE_URL=http://127.0.0.1:8123`，不加路径后缀。不要把模型密钥放入 Web。按约定选择 `VITE_SKILLS_API_PROTOCOL`。换配置后再启动 `npm run dev`，以终端给出的实际 URL 为准。

## 从屏幕到代码

| 想改哪里                 | 入口与边界                                                                                                                                                                                                                                                 |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 项目、画板、分镜和时间线 | [编辑状态](desk.ts)、[时间线](timeline.ts)、[预演](proposal.tsx)、[保存](versions.tsx)。从用户选择的位置修改，保留其他同源位置与独立音轨。                                                                                                                 |
| 早期绘画和视频           | [版本编辑](../images/version-studio.tsx)、[系列](../images/series-studio.tsx)、[首帧和历史](../videos/videos-page.tsx)。导入现有成果时保留源作品。                                                                                                         |
| 创作 Agent 和统一 Skill  | [项目 Agent](P6.md)、[跨场与证据](P7.md)、[从对话到项目](P8.md)、[技能协议](../../api/skill-protocol.ts)。固定版本、用户授权、试拍回执与付费边界在服务端复核。                                                                                             |
| 三维导演与任务           | [片场](stage/stage-screen.tsx)、[导演](stage/director.tsx)、[提交](stage/use-submission.ts)、[片场 API](../../api/creative-stage.ts)。预演、采纳、本地撤销、存版、渲染、回到剪辑分开操作。                                                                 |
| 动作库、BVH 与源时钟     | [动作库](stage/motion-shelf.tsx)、[BVH](stage/bvh.ts)、[源骨架](stage/motion-source.tsx)。源文件本地解析，后端只收采样。源区间入点和出点都计入。                                                                                                           |
| 脚步和托举               | [动作协议](../../api/creative-performance.ts)、[接触协议](../../api/creative-contacts.ts)、[接触编辑](stage/contact-editor.tsx)、[接触轨](stage/contact-lanes.tsx)、[实测回执](stage/use-surface-proof.ts)。编辑后失去匹配的回执不得作为当前检测结果显示。 |
| 版本、视口和导出         | [实时视口](stage/viewport.ts)、[版本](stage/version-picker.tsx)、[交付](stage/delivery-preview.tsx)、[工程](stage/scene-package.ts)。切换版本保留用户视图和参考时钟。                                                                                      |

## 《岚》复验脚本

| 检查       | 操作和预期                                                                                                                                                                        |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 无付费首轮 | 在新建私人副本里试演双镜。仅收藏不换原镜，采纳后可撤销。保存并重开，检查版本、机位和动作库。                                                                                      |
| 导入与键盘 | 用验收包内 `samples/Lan-Walk.bvh`，30 fps，Y 向上，选 15–134 帧，终点对齐到 120 帧。源 61 对应镜内 46，End 跳到 134 对应 119。Shift+Tab 时试演条不能遮挡焦点。该 BVH 是独立样本。 |
| 接触与证据 | 在原本机精渲样本中，左脚报告跳到第一镜第 86 帧，掌心报告跳到第二镜第 42 帧。触碰 38 改 39 后旧报告失效，撤销后恢复。新渲染按实际报告定位，不写死示例帧。                          |
| 局部修改   | 原始第二镜触碰 32、托起 37，镜内选区 `[24,48)`。调整后为 38、43。保持首尾、机位、脚步和右侧动作，按帧比较并核对采纳、撤销、重做和工程重开。已采纳版不用再延后一次。               |
| 故障和恢复 | 在隔离任务中模拟失联或中断。刷新先查原任务，确认请求数与估算不增加。取消、权限失效、角色换版和过期时应停止。                                                                      |
| 产品体验   | 核对明暗模式、中英文、长名称、中文输入、键盘、触控，覆盖 320、390、844、1280 像素。先检查实际点击、滚动和焦点，另存无敏感内容的截图。                                             |

## P10B 首个切片

在同一个镜头里试演两种情绪的走位。第一片（受控两版）已交付，用法见 [P10B](./P10B.md)。真实走位采样和一句话出两版尚待开发，继续时仍按以下几点。

1. 保留一个大视口。导演区域显示当前选区、受保护轨道、要读的素材、Skill 版本、预计调用和本地计算。候选可以独立等待、取消和继续。不要自动把最先完成的结果写回原镜。
2. 原版和两个候选共用播放头、机位和画幅。可切换、并排、跳到脚滑或手势差异最大的帧。窄屏保留单视口和版本切换，时间线、当前状态和撤销可达。区分实时预估与重开工程测量。
3. 支持「只收藏」「采纳当前版」「放弃并返回原帧」。应用只写一次撤销。换项目、换分支、换角色、改锁或基版变化时使原审批失效。复用 [动作回归](./__tests__/stage-motion.test.tsx)、[重定向](./__tests__/stage-bvh.test.ts)和[恢复](./__tests__/stage-recovery.test.tsx)。
4. 与后端共同确定候选身份、恢复、授权和逐版结果后，再扩展 Zod 与 UI。按[验证矩阵](../../../docs/agent-guidance/verification.md)补构建、体积、样式层、分块与浏览器检查。最后在真实项目上验证 GPT 选用 Skill、MCP 回执、两次采样、只采纳一版以及重开工程。

P10A 最后布局改动后有 294 项 Studio 测试、构建与生产浏览器夹具通过。单独检出当时的干净提交与 P9 基线，均出现过 [韩语统计](../../locales/__tests__/korean.test.ts)失败。当时的全量通过包含并行统计修改。合并后单独复测该用例，用实际差异判断是否仍存在。

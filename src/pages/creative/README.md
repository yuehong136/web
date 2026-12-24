# Cairvo Studio · 可编辑项目

[换机接手与后续计划](./CONTINUE.md)列出 Windows 上的前端准备、两仓进度入口、《岚》回归步骤和 P10B 后续切片的建议。

Studio 的入口为 `/creative`。用户可以直接导入、从画板开始、按卡片编排，或先向规划助手描述目标。四种起点进入同一份项目。打开「迎风」会新建一个私人副本，包含三张[原创静帧](../../assets/creative/README.md)、九秒合成环境音和四个可编辑的封面图层。打开示例无需调用模型。

在已保存的作品中按 `D` 打开[试拍与精修](./P2.md)，按镜头或图层设置范围、比较候选，并核对调用费用。

在「场次」里可按集组织镜头、固定设定、编辑对白并从审片回到原镜头。详见[跨集创作、声音与分场任务](./P3.md)。

多人协作可从[团队改片与专业交接](./P4.md)了解分支编辑锁、按帧审片、版本对照、AI 交接清单与 Blender 回传。

在已保存的作品里按 `K` 打开[创作技能](./P5.md)，可以逐帧校准 AI 提案、固定停稳时长、试用可编辑片名，或把做法带到其他项目。

在自有项目里按 `A` 打开[项目 Agent](./P6.md)，一起规划镜头和封面，比较两轮建议，选好候选后再合并试放。

打开[《星引 · 岚》和跨场导演](./P7.md)，查看角色部件、连续性对照、自动试剪和按图号取回的复核依据。

[从对话带到项目试剪](./P8.md)，用同一版技能生成候选，修改一镜并返回当前回执。

打开[《岚》的三维片场](./P9.md)，在同一个镜头里排动作、改绑定、比较保存版本、调用导演助手、拆层到画板，或通过 Blender 交付工程。

在[《岚》的双镜练习](./P10A.md)中用 AI 生成走位、复用项目动作、重定向 BVH，再只修改抓取的时机，按帧复核掌心和鞋底。

同一个镜头想比较两种演法时，用[两版表演](./P10B.md)，选好一版再采纳。

## 贡献时要保留的行为

| 场景           | 实现与约束                                                                                                                                                                                                                              |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 回到项目       | [项目库](./recent.tsx)按分支打开，链接包含项目与分支。单图封面优先使用当前版本的导出。项目、版本和资产均按租户和用户隔离。                                                                                                              |
| 拖入与找回     | [导入](./actions.ts)在清空选择器前复制 FileList。旧图库、绘画版本、视频记录均经服务端校验后独立复制。重连必须匹配原件摘要。素材属于项目，在分支间共享。                                                                                 |
| 编辑同一段内容 | [画板](./board.tsx)、[分镜](./storyboard.tsx)与[剪辑](./monitor.tsx)共享[编辑状态](./desk.ts)。画板独立设定比例。镜头可有多个备选，每次放置各自选择，声音保留独立入点。所有时间区间左闭右开，剪辑使用 24 fps 整数帧。                   |
| 试换与退回     | 直接操作、[编排和提案](./proposal.tsx)共用[替换函数](./timeline.ts)。[对照](./frame-review.tsx)可切换原版、滑动、并排、试放。画幅不同默认并排。复制途中选区改变，只保留素材。放弃时恢复视图、帧、镜头、图层和面板。                     |
| 采用与保存     | 试放期间原文档不变。[预检](./versions.tsx)成功才允许采用，采用写入本地撤销历史。保存版本再次预检，提交基准版本、证明和幂等键。412 时可另存分支。已保存的锁定项须单独解锁并保存。切页有离开保护，刷新前仍须保存。                        |
| 明确的付费边界 | [规划](./planner.tsx)仅发送简报、语言、勾选素材的名称、类型、时长，单镜替换另含目标镜头名和时长。模型只给出候选卡片。生图使用[独立确认](./generate.tsx)，结果可从个人记录重新导入。未知费用保持未知。取消试放不会撤回已发生的模型调用。 |
| 导出           | [导出](./delivery.tsx)固定在一个已保存版本。纯画板直接下载 PNG，加入剪辑后也能出审片和交接包。交接包可包含备选、隐藏图层、原片及声音，交付前先核对范围。                                                                                |

服务端为 MultiRAG 的 `/api/v1/creative`。Web 分别用[作品结构](../../api/creative-document.ts)、[传输](../../api/creative.ts)和[任务](../../api/creative-jobs.ts)校验响应。`creative_studio.enabled` 控制租户访问，`creative_studio.planner` 另控规划。两个列表默认均空。旧绘画、视频入口继续可用。

## P0 设计取舍

- [Google Flow 的多镜预览](https://blog.google/innovation-and-ai/models-and-research/google-labs/google-flow-agent-preview/)和 [Luma 的创作板](https://lumalabs.ai/learning-center/articles/welcome-to-luma-agents)提供了从意图到多镜提案的参照。Studio 把提案放在作品旁边，操作者可以逐镜删改或跳过助手，直接开始剪辑。
- 结合 [InvokeAI 暂存结果](https://github.com/invoke-ai/InvokeAI/blob/8adf6f21b26d5a4ef9f2eb53fcafe9e02bded5b3/invokeai/frontend/webv2/src/workbench/canvas-engine/controllers/stagedResultController.ts#L72-L110)和 [Premiere 分屏对照](https://helpx.adobe.com/premiere/desktop/get-started/source-and-program-monitor-adjustments/compare-edits-to-clips-in-the-program-monitor.html)，把相同的原位试放操作扩展到分层画板和带声音的剪辑。修改点导航按帧去重，便于检查有变化的位置。
- 参考 [Codex 工具调度](https://github.com/openai/codex/blob/ad29dc197acc3e38c27f01969b6826214825e188/codex-rs/core/src/tools/orchestrator.rs#L148-L196)、[Anthropic 长任务实验](https://www.anthropic.com/research/harness-design-long-running-apps)和 [OpenAI 结构化输出](https://developers.openai.com/api/docs/guides/structured-outputs/)，在 P1 将规划限定为单次请求。模型返回仍要做候选范围、引用和时长校验。编辑器保留独立的预检、采用和持久化步骤。
- 使用 [react-window 动态行高](https://github.com/bvaughn/react-window/blob/3a905d94303ce3c77394f1a16c956fd33d80d862/lib/components/list/useDynamicRowHeight.ts)按视口挂载分镜、场次和审片索引。画板用 [Konva 的裁切](https://konvajs.org/docs/sandbox/Scale_Image_To_Fit.html)与[原生文字输入](https://konvajs.org/docs/sandbox/Editable_Text.html)，滑动分隔复用 [Base UI Slider](https://base-ui.com/react/components/slider)。键盘、输入法与窄屏属于同一交互的验收条件。

## 复验

在 Web 仓库根目录运行 `npx --no-install vitest run src/pages/creative`。协议和路由变更另跑 `npm run test:api` 及[仓库验证矩阵](../../../docs/agent-guidance/verification.md)。人工回归可使用相同的示例副本。

1. 从三镜开场，拆分首镜，只替换一处。对照时验证原声、相邻位置和总帧数。试放后分别执行放弃、采用、撤销和保存。
2. 同账号两窗口打开同一分支。一个窗口保存，另一个保留本地修改并另存分支。重开两条链接，确认选区和版本未互相覆盖。
3. 独立建立竖版画板。输入中文标题并锁定底图，保存后导出 PNG。调整落款的锁定状态另存一版，导出像素应相同。进入剪辑后检查固定版本的画面。
4. 导入带声音的视频和另一条音频。调整源入点和出点，试换短于目标的区间应被阻止。导出审片和 ZIP，用 OpenTimelineIO 读回 `cut.otio`，逐轨核对时长、相对媒体路径和 `manifest.json` 摘要。
5. 使用[大分镜测试](./__tests__/editing.test.ts)与[交互测试](./__tests__/studio.test.tsx)核对 1,920 镜末帧定位和挂载窗口。此夹具用于检查索引与渲染数量。实际媒体的性能分位数、创作者盲测、专业剪辑软件回传及团队多人编辑仍需单独验收。

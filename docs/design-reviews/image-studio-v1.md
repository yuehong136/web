# 绘画工作台 · 作品版本与图层编辑

核对时间为 2026 年 12 月 19 日至 20 日。入口在 `/images`。后端协议、JSON Schema 和六版样例由 MultiRAG 的 `docs/image-studio/` 维护。Web 的 [API 定义](../../src/api/image-artworks.ts)负责验证实际响应，功能随当前租户的能力开关开放。

## 从结果到可编辑作品

1. **找作品。** 「创作记录」以生图请求为单位，保留原来的模型、用量和下载入口。「我的作品」以创作目标为单位，支持名称、收藏、来源、模型和日期筛选。旧结果先独立保存，再选「加入作品」。同批多张候选各占一版，拆分返回的所有裁片组成一版。
2. **选一版继续。** 点底部缩略图切换，点「来自 V…」追溯父版，点分支数只看直接子版。主图决定下次从作品库进入时打开哪一版。收藏只标记选中版本。从创作记录进入时优先打开对应结果，便于核对刚完成的任务。
3. **做两版对比。** 先选当前版，点「对比」，再点另一版。同尺寸支持滑动和并排，不同尺寸用并排。选「改第一张」或「改第二张」时，输入区展示所选的版本。只在用户提交时调用模型。追加参考不会改变底图的父版。
4. **拆层与排版。** 选「继续创作 → 拆分为图层」，核对模型、输出上限与是否识别文字。确认这一步会产生生图费用。得到可靠位置后可以拖动、旋转、缩放、调序、显隐和修改透明度。背景锁定在底部，隐藏后可导出带透明通道的 PNG。
5. **改字。** 选择非背景图层，点「替换为文字」。先看原件，再手输或点「填入识别文字」。已有文字可点「编辑文字」。字体、颜色、对齐、字号、行高或文本变化后自动试排，输入法组字时暂停。新预览完成后可点「应用文字」。它会替换整个裁片的显示，包括其中的装饰。可切回「原图层」。
6. **保存或交付。** 「保存新版本」保留父版，追加一版排版。导出、对比、用作底图和传给视频页均取选中版本的完整成图。仅保存、预览、导出或进入视频页不会提交生图或视频生成。删除前先看引用影响，主图和在途任务有额外保护。

### 快捷操作与离开保护

| 位置     | 操作                                                                                                                                                                             |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 画布     | 选中可见的非背景图层后用方向键移动 1 像素，按住 Shift 移动 10 像素。滚轮缩放跟随指针。点百分比看 100%，点适合窗口看全图                                                          |
| 图层列表 | 拖握柄、点上下移按钮，或聚焦握柄按空格，再用方向键调序。空格确认，Esc 取消本次排序。窄屏改用横向列表                                                                             |
| 编辑器   | Ctrl 或 ⌘ 配合 Z 撤销，Shift + Z 重做，S 保存新版本。文字输入时保留输入框自己的快捷键                                                                                            |
| 离开     | 切换版本、关闭编辑器和站内导航会保护未保存的更改。刷新和关闭标签页依赖浏览器的离开提示。开启多尺寸排版后，以「草稿已同步」提示为准。未开启时或断线期间，尚未保存的改动只在内存中 |

## 第三期 · 从一份设计交付多种尺寸

1. 打开图层版，在画布点选可见像素。透明处可以选到下层。多层相交时点「切换重叠图层」或按住 Alt 点击。锁定阻止误拖和误改，仍然允许选中后解锁。命中使用[独立的缩放遮罩](../../src/pages/images/layer-hit.ts)，整组预算为 1200 万像素。纤细边缘可能受降采样影响，可以用图层列表精确选择。
2. 打开「多尺寸排版」。方形、横版和竖版共享图层与标题。点「单独修改」为某个尺寸改标题。选中的对象可单独移动、缩放或恢复自动排版。安全区提示和最终图像以[服务端预览](../../src/pages/images/layout-studio.tsx)为准。原拆层背景可选择随主体移动，减少残余阴影错位。
3. [草稿](../../src/pages/images/use-studio-draft.ts)按所有者、作品和父版隔离。先读取明确指定的草稿，没有指定时进入排版才恢复最近一份。另一窗口抢先保存时，选择「另存草稿」保留本地编辑。已有 AI 背景留在原草稿。断线后未同步的内容需要保持标签页打开。
4. 选择需要交付的尺寸，点「保存 N 个版本」。每个尺寸都可以继续编辑。保存和下载不调用生成模型，也不会改主图。重开同一份已交付的草稿会直接显示下载入口。
5. 使用「AI 换背景」时先核对背景描述、模型、发送内容与费用。只提交一次文字生图，不发送图层。生成后对照原图，采用后再保存为新版本。改稿后需再次预览候选。可以从「创作记录」中的「回到换景草稿」继续。若已删除草稿或放弃该候选，创作记录会保留用量。
6. 绘画参考图和视频首帧使用同一个[成品选择器](../../src/pages/images/finished-image-picker.tsx)，通过作品和版本读取对应完整输出。原始图片列表过滤拆层裁片与换景候选。

[排版请求](../../src/hooks/use-layout-request.ts)与[响应校验](../../src/api/image-layouts.ts)分别处理查询生命周期和数据边界。临时预览不写正式版本。前端确认交付回执与当前作品、修订、勾选项顺序和已采用的背景批次全部匹配。后端仓的 `docs/image-studio/LAYOUTS.md` 维护路由、权限、草稿修订和计费规则。

## 3.2 · 多点标注和批量 AI 编辑

1. 进入「我的作品」，打开要修改的版本，点「AI 标注编辑」。在[任务列表](../../src/pages/images/edit-rail.tsx)中可以复制任务或加入同一作品的其他版本。一份草稿共用一个模型，容纳 1 至 6 项任务，每项最多 12 条标注。
2. 用「标注引导」在[画布](../../src/pages/images/edit-canvas.tsx)上打点、画箭头、框选或涂画，逐条填写要求。编号对应[独立的标注图](https://developers.openai.com/api/docs/guides/image-generation#guide-an-edit-with-markup)。多个标注合为一次编辑，模型仍可改变其他区域和输出尺寸。只写整体要求可以做整图编辑。此入口目前为火山引擎 Seedream 5.5 开放整图编辑。
3. 需要保留其他区域时选「仅改选区」，用矩形或笔刷添加区域，橡皮擦去多余部分。服务端将结果裁回原尺寸，逐像素保留选区外的 RGBA。羽化只向选区内延伸，默认 24 像素，可调至 0 至 64 像素。预检时核对模型接收的完整底图及选区，不要把选区当成隐私遮挡。
4. [标注快捷键](../../src/pages/images/use-edit-marks.ts)在画布聚焦时生效。Enter 或空格在中央放置标注，方向键移动，按住 Shift 加大步幅，Delete 或退格删除。可撤销和重做。[草稿](../../src/pages/images/use-edit-session.ts)在停手 450 毫秒后同步。离线时保留页面，发生冲突时可另存。刷新后可从「创作记录」点「回到编辑草稿」。
5. [提交前](../../src/pages/images/edit-approval.tsx)逐项核对来源、发送内容、尺寸、费用和最多调用次数。预检有效五分钟。费用未定、范围重叠和上次结果未知分别确认。若服务商结果未知，请先核对账单。同批尚未发送的任务会取消，刷新不会重发。「只重试这一项」需要重新确认费用。
6. 在[结果区](../../src/pages/images/edit-results.tsx)滑动或并排对比，勾选满意的候选，点「采用所选」。各项分别追加到来源版本下，保留原版和主图。草稿用量包括重试和已丢弃候选。底图的生成费用单独计算。

[工作台](../../src/pages/images/edit-studio.tsx)通过[请求钩子](../../src/hooks/use-edit-request.ts)和[编辑 API](../../src/api/image-edits.ts)读写草稿、查询批次和费用。后端仓的 `docs/image-studio/EDITS.md` 记录模型能力、任务状态、采用与恢复协议。

## 3.3A · 可编辑模板

1. 从「我的作品」打开一个版本或进入「多尺寸排版」，点「个人模板」→「存为模板」。[设置表单](../../src/pages/images/template-form.tsx)显示来源。只有一个原版时，其他画幅按规则推算，套用后需逐一核对。同步过的普通草稿会保留三个画板各自的位置。
2. 将已有文字标成标题、日期或普通文案，或新增标题、日期。选择 1 至 24 处可填内容，决定每处能否移动和缩放。默认保护可见主体。平面图整张作为底图，上面的文字仍在原图中。新增文字单独成层。
3. [模板列表](../../src/pages/images/template-library.tsx)只显示本人在这件作品下保存的模板。每次「套用」都会从模板记录的来源版本打开独立草稿。原版、模板和以前填写的草稿都保留。若要重新设计模板，请返回原版另存。
4. 在[填写区](../../src/pages/images/template-fields.tsx)改字，三种尺寸共用一份文案。点「只改横版」可为横幅单写一份，点「恢复共享」再次跟随。可以在画布上选中文字框。允许移动的图层支持拖动、方向键微调和 Shift 加方向键移动 10 像素。单个对象恢复自动排版时会回到该画板保存的位置。
5. 文字和受保护主体或其他文字重叠时，保留预览并阻止问题画板交付。有可修改的字段时点「定位文字」回到输入框。也可以取消勾选该尺寸。5% 安全区为裁切风险提示。
6. 核对底部的版本数、主体层数、可编辑文字数和调用次数，再保存所选尺寸。模板填写、保存和导出均不调用模型。分层作品可单独确认一次背景生成，查看候选后再采用。通用 AI 标注编辑会生成新的平面分支。
7. 打开新版本可继续编辑文字。对照框左侧显示编辑前的内容，右侧显示新预览。模板新增文字使用透明原件，恢复原件会清空该层文字，可以撤销。

[排版 API](../../src/api/image-layouts.ts)核对模板身份、父版与交付修订。删除模板后无法再次套用，已有草稿仍可编辑、另存和发布。删除来源版本或被引用的背景前需解除相应引用。服务端能力、模板字段和删除约束见后端仓 `docs/image-studio/TEMPLATES.md`。

## 3.3B · 系列与项目素材

「个人模板」→「做系列」可将 1 至 10 组资料套用到三种画幅，按行使用不同的背景与商品，逐幅确认后保存为可编辑版本。[系列编辑](image-series.md)说明列映射、独立设置、素材版本对比、失败重试、打包和验收入口。

## 产品依据

[Figma Buzz 品牌控制](https://help.figma.com/hc/en-us/articles/33155043230487-Set-up-brand-controls-for-your-team-with-Figma-Buzz)提供了锁定对象和套用前核对的参考。[Google Pics 图层编辑](https://blog.google/products-and-platforms/products/workspace/nano-banana-google-pics/)用于核对单独编辑对象的路径。[Canva Autofill](https://www.canva.dev/docs/apps/rest-apis/reference/autofills/create-design-autofill-job/)将模板与填充数据分开。当前范围是单件作品下的个人模板，一份草稿一次交付最多三个尺寸。

[Figma Buzz 多尺寸设计](https://help.figma.com/hc/en-us/articles/34324344840855-Resize-assets-in-Figma-Buzz)用于核对共享内容与单尺寸覆盖。[Konva 透明命中实现](https://github.com/konvajs/konva/blob/46b890fea10a92e3d91a51bba346d7b35cc5580c/src/Shape.ts#L835-L885)用于核对图层选择。[InvokeAI 候选提交](https://github.com/invoke-ai/InvokeAI/blob/244e4237ffd7e5a06800e4dae17f80eabde5cc88/invokeai/frontend/webv2/src/workbench/canvasProjectMutations.ts#L788-L832)用于核对预览、采用和提交的时机。

| 参考                                                                                                                                                                                                                                                                 | 采用的交互及边界                                                                                                   |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| [Google Pics 图层编辑](https://blog.google/products-and-platforms/products/workspace/nano-banana-google-pics/) 和 [Photoshop 生成式填充](https://helpx.adobe.com/ca/photoshop/desktop/create-open-import-images/create-images/edit-images-with-generative-fill.html) | 将拆层和后续编辑分开。保留原件，让用户可以还原某一层或从父版重做。拆层重建的背景可能改变纹理和阴影                 |
| [ChatGPT Images](https://help.openai.com/en/articles/11084440-images-in-chatgpt) 和 [Midjourney Editor](https://docs.midjourney.com/hc/en-us/articles/32764383466893-Editor)                                                                                         | 从选中的图继续编辑，支持局部修改、图层调序和撤销。在再次消耗额度前展示底图与去向                                   |
| [Figma 版本历史](https://help.figma.com/hc/en-us/articles/360038006754-View-a-file-s-version-history)                                                                                                                                                                | 以缩略图和来源关系组织历史。用户显式保存一个可追溯的分支。拖动过程只保留本地撤销记录                               |
| [火山方舟图像生成 API](https://docs.volcengine.com/docs/ark/image-generation-api?lang=zh)                                                                                                                                                                            | 只在模型支持并且用户开启识别时提供纯文本建议。艺术字、混合裁片及旧版可能没有建议。用户选择后先试排，不直接覆盖原件 |

## 源码核对与实现取舍

下列开源链接固定到核对时读取的提交，便于复查。应用依赖按仓库锁文件安装，源码参考和实际安装版本分开管理。

- [Penpot 组件的属性分组](https://github.com/penpot/penpot/blob/366d8de68a3d90dc2e0eaa732cdecf43a6224156/common/src/app/common/types/component.cljc#L42-L65)将内容与几何等修改分开处理。模板分别保存共享文案、单尺寸覆盖和位置，恢复共享文字时保留手调位置。[ComfyUI 的输入校验](https://github.com/Comfy-Org/ComfyUI_frontend/blob/c722f5bda16a6ac16f700067769cd5d5e67d76b4/src/stores/appModeStore.ts#L90-L118)提供了检查输入是否仍绑定到有效对象的参考。此处由服务端核对图层身份、来源和可改属性。
- [InvokeAI 的候选状态检查](https://github.com/invoke-ai/InvokeAI/blob/8adf6f21b26d5a4ef9f2eb53fcafe9e02bded5b3/invokeai/frontend/webv2/src/workbench/canvas-engine/controllers/stagedResultController.ts#L78-L138)用于核对采用前的重新确认。排版换景的候选绑定在原草稿修订，用户改稿后需重新预览，保存版本时再次检查计划。
- [InvokeAI 的候选采用](https://github.com/invoke-ai/InvokeAI/blob/8adf6f21b26d5a4ef9f2eb53fcafe9e02bded5b3/invokeai/frontend/webv2/src/workbench/canvasProjectMutations.ts#L775-L835)和 [LobeHub 的任务轮询](https://github.com/lobehub/lobehub/blob/89aa2179b1dcb527daac0621db4fa49f0a828f80/src/store/image/slices/generationBatch/action.ts#L160-L224)分别用于核对候选和正式版本的边界、活动任务的恢复。这里由后端持有批次，前端只在需要时读取进度。
- [ComfyUI 的羽化](https://github.com/Comfy-Org/ComfyUI/blob/3c786618c44d24ee483cc5a5ca9f943e10a8ee3a/comfy_extras/nodes_mask.py#L303-L348)与 [Krita AI Diffusion 的选区处理](https://github.com/Acly/krita-ai-diffusion/blob/76feb9a9dfd565d7c3412526a6c305611c5a129c/ai_diffusion/backend/workflow.py#L912-L922)用于核对边缘过渡。严格选区采用到内部边界的距离计算权重，保护外侧像素。
- [InvokeAI 的画布对象变换](https://github.com/invoke-ai/InvokeAI/blob/efebbd8e16f1eddaa8e20d4c9a3b43597965269c/invokeai/frontend/webv1/src/features/controlLayers/konva/CanvasEntity/CanvasEntityTransformer.ts#L218-L290)与 [Konva Transformer](https://github.com/konvajs/konva/blob/a76ac5a43f2cd9c55313078386dc4de6929348cc/src/shapes/Transformer.ts#L297-L318)提供了拖动、旋转吸附、变换边界的参照。[画布实现](../../src/pages/images/layer-scene.ts)按需加载 Konva Core、Image 和 Transformer。中心点、位移和缩放以原图像素记录，视口缩放独立。参照 [指针缩放](https://konvajs.org/docs/sandbox/Zooming_Relative_To_Pointer.html)和[键盘事件](https://konvajs.org/docs/events/Keyboard_Events.html)分别处理视口和微调。
- [tldraw 的历史合并](https://github.com/tldraw/tldraw/blob/4ef85f2787670b6eaaf5e4f94786dac1bac9bd93/packages/editor/src/lib/editor/managers/HistoryManager/HistoryManager.ts#L268-L304)将一次操作的连续变化合并。[排版历史](../../src/pages/images/layer-history.ts)在拖动结束时提交，滑杆一次连续调整只占一个撤销步骤。最多保留 80 步。撤销后产生新改动会清空重做栈。
- [dnd-kit 的键盘排序](https://github.com/clauderic/dnd-kit/blob/5fb553acf8c1b76812db82f595290903ebd56508/packages/dom/src/sortable/plugins/SortableKeyboardPlugin.ts#L54-L92)及 [React 绑定](https://github.com/clauderic/dnd-kit/blob/5fb553acf8c1b76812db82f595290903ebd56508/packages/react/src/sortable/useSortable.ts)用于核对键盘和指针的职责。[图层排序](../../src/pages/images/layer-order.tsx)复用本仓已有的 core 与 sortable。拖动时将方向键和 Esc 交给排序器，结束后交还对话框。顺序只改变深度，原件标识和来源编号稳定。
- [ComfyUI 的遮罩和绘制结果保存](https://github.com/Comfy-Org/ComfyUI_frontend/blob/2af1d7676c1a953f12883d312b7d94f0e84bc323/src/renderer/extensions/maskEditor/composables/useMaskEditorSaver.ts#L70-L103)将不同用途的文件分别引用。[版本绑定](../../src/pages/images/version-binding.ts)区分底图、参考、裁片和完整合成图，选区只跟随当前底图。可靠布局缺失或超出预算时仍可逐张查看文件。
- [React Router 的导航阻止](https://reactrouter.com/7.18.8/how-to/navigation-blocking)和 [MDN 的页面离开说明](https://developer.mozilla.org/en-US/docs/Web/API/Window/beforeunload_event)分别对应站内后退和整页离开。[离开保护](../../src/pages/images/use-version-guard.ts)为排版、作品名和文字草稿共用一个拦截器。只在存在改动时安装整页离开提示，返回登录页仍可进行。

## 连接与故障处理

[作品请求](../../src/hooks/use-artwork-request.ts)按租户和用户隔离查询。先读能力，再启用相应入口。旧服务器仍能用创作记录。缩略图按需读取，预览和文字建议使用私有请求。查询键、URL 和日志不包含识别文本或用户输入的替换文字。

- 付费请求附带显式来源和固定请求标识。服务端发布延迟时保留原批次。前端跟踪原请求，发布后只刷新受影响的列表和版本摘要。关联修复、预览和导出不能重放付费请求。
- 改名、主图和删除使用作品修订号。冲突时先刷新再确认。收藏显式指定目标状态。删除作品、版本和创作记录的影响分别计算。
- 导出与试排以服务端图像和字体为准，浏览器可使用降采样预览。支持的范围是已拆分栅格和受限文字。当前不提供任意字体上传、多用户实时协作或 PSD 导入导出。

## 回归入口

```sh
npm run test:api
npx --no-install vitest run src/pages/images src/hooks/__tests__/artwork-publication.test.tsx
npm run lint:file-size
npm run verify:test-inventory
npm run build
npm run check:chunk-cycles
npm run check:css-layers
npm run check:bundle-size
```

[绘画浏览器脚本](../../scripts/browser/verify-image-studio.mjs)由后端仓的 `tests/acceptance/test_image_studio_web.py` 调用。先构建当前 Web，再按后端的 `docs/image-studio/LAYOUTS.md` 执行。它通过标准输入拿到隔离服务的短期凭证，独立启动本机构建预览，不复用登录会话。

用 `-k templates` 可单独检查模板场景。在英文桌面创建模板并锁定主体，核对短屏按钮、共享与独立文案、撤销和重做。在中文手机视口恢复同一草稿，核对两份交付。后端读取图层、文字、原件和成图尺寸，断言填写和交付没有新增模型调用。[草稿回归](../../src/pages/images/__tests__/studio-draft.test.tsx)覆盖输入分组、位置限制与恢复普通排版。

[批量编辑浏览器验收](../../scripts/browser/verify-image-edits.mjs)复用同一后端入口，检查多点标注、混合尺寸、费用确认、冲突恢复、采用和触屏操作。[几何单测](../../src/pages/images/__tests__/edit-geometry.test.ts)校验坐标和笔迹，[会话回归](../../src/pages/images/__tests__/edit-session.test.tsx)覆盖草稿同步与已打开的费用面板刷新。

浏览器验收分两组。隔离环境使用已知尺寸和颜色的几何图层，验证撤销、排序、离开保护、触屏、下载、语言和明暗模式。真实模型只用专用素材，核对从原图到拆层、文字替换、主图和分支的真实路径，读回 PNG 检查透明通道。额外从排版后的版本再拆层，验证识别建议与父版。人工核对计价时按不同的生图批次汇总，避免按裁片、排版版本数或渲染次数重复统计。

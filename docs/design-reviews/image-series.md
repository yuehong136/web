# 绘画 3.3B · 系列编辑

[个人模板](image-studio-v1.md#33a--可编辑模板)固定版式和受保护的主体。系列保存不同城市、场次或商品的资料。用户先看三种尺寸的实际画面，再勾选要保存的可编辑版本。单张创作路径没有新增必填项。

## 从模板到交付

1. 从「我的作品」进入已保存模板的作品，打开「个人模板」→「做系列」。新系列从两行开始。「我的系列」里的「继续编辑」可以恢复资料和交付记录。只有本人可以读取。系列和项目素材分别受能力开关控制。
2. 每行一组资料，包含方形、横版、竖版三幅。可复制、移动、删除或新增行。桌面「全览」用于横向对照，「焦点」用于调整一幅。小屏可以逐行切换，画幅下方保留编辑与交付操作。
3. 手填或打开「导入资料」，粘贴表格或选择 UTF-8 CSV。先看列映射与行预览，再确认替换已有行和单幅设置。一次撤销可以恢复导入前的系列。上限为 256 KiB、64 列、10 行资料。可关闭表头识别。至少映射一列文案，同列不能重复分配。行名可自动编号。公式、网址和带前导零的日期都保留为文字。不会根据单元格内容执行脚本或请求图片。
4. 选中文字可在「本行共享」与「仅当前画幅」之间选择。提交前显示受影响的画幅。独立文案可对照共享值。「恢复文字同步」保留位置和显隐设置。位置、缩放、装饰层显隐也可单独覆盖、同步或恢复。切到焦点视图后可拖动对象，用方向键微调。
5. 「检查交付」区分通过、请确认和需修正。可定位文案或位置问题，或排除当前有错误的画面。「仅选通过」会同时排除警告、错误和未完成检查的画幅。逐幅确认后也可保留有提醒的画面。画幅独立勾选，每行一起保存。原主图不变。
6. 关闭后可从「交付记录」恢复进度，查看复用标记、打开版本、重试当前修订的失败行。可勾选部分版本打包 ZIP，或逐一下载 PNG。ZIP 的清单包含行名，分享前核对。送往短片页只转交首帧，生成视频仍需在该页选择模型并确认。

举例，某行原来三幅都使用同一标题。先把横版标题独立改为「夜场」，再把共享标题改成「城市漫游」。此时方形与竖版更新，横版继续显示「夜场」。若另一个城市仅修改了日期，已交付且输入不变的画幅可以直接复用。

## 跨作品素材

当前作品就是项目。[项目素材](../../src/pages/images/series-assets.tsx)可以固定自己其他作品中某一版的整图，或其中一个可见图片层的原件。分层版本需先有完整导出，才能把整张画面加入项目。背景作用于整行，商品或原件可以替换未受保护的前景。风格与构图只收藏为参考。整图模板无法拆换背景或商品。

作品换主图不会带动现有系列换图。加入新版后，[匹配逻辑](../../src/pages/images/series-project.ts)按来源作品、用途和图层 ID 查找已固定的更高版本，优先展示最新一版。选「切换到 V…」后先并排对照，确认受影响的行。确认只改当前系列中使用旧版的引用，整次更换可以一步撤销。旧素材仍在，已交付图像不会被覆盖。删除来源或移除仍有引用的素材会被阻止。

## 请求与恢复

- [模板库](../../src/pages/images/template-library.tsx)按需加载编辑器和素材架。[资料导入](../../src/pages/images/series-import.ts)在本地解析和映射，服务端只接收用户确认过的字段。
- [编辑历史](../../src/pages/images/use-series-document.ts)合并连续输入，空闲 360 毫秒后按修订号保存。上一次保存未完成时继续保留新输入。冲突后可加载最新内容或另存。离开前检查未保存内容。
- [预检查询](../../src/hooks/use-series-request.ts)优先当前行、已选与可见行。查询按账号与作品隔离，不把原文放进查询键。行名、顺序与勾选独立于视觉内容。更换素材时保留其他行的对象引用，继续使用有效预览。服务端仍会复查来源与版本。
- [交付请求](../../src/api/image-series.ts)只提交本修订所选行的凭据和零调用上限。服务端复用相同计划，按行提交。完成后重新读取版本和可用性。交付清单改变或版本被删除时要求刷新后再下载。具体接口与停用顺序见 MultiRAG 仓 `docs/image-studio/SERIES.md`。
- 本期接受手填、文件和本人固定的素材。没有连接知识库字段或自动发起付费 AI 处理。使用已生成的素材不会再次计费。

## 产品与源码依据

- [Figma Buzz 批量创建](https://help.figma.com/hc/en-us/articles/31271824185623-Bulk-create-assets-in-Figma-Buzz)按列关联字段与对象。[Adobe Express](https://helpx.adobe.com/express/web/bulk-create-and-automate/bulk-create.html)在生成前管理和预览各份变体。这里把导入、列匹配、替换确认和画面检查分开，图片来源只在项目内选择。
- [Canva Autofill](https://www.canva.dev/docs/apps/rest-apis/reference/autofills/create-design-autofill-job/)把模板填充交给异步任务。这里给用户保留逐行回执，允许再次打开和单行重试。
- [Penpot 的组件属性组](https://github.com/penpot/penpot/blob/366d8de68a3d90dc2e0eaa732cdecf43a6224156/common/src/app/common/types/component.cljc#L42-L65)记录哪些属性已被本地修改。这里分别处理内容、几何、显隐，恢复其中一项不清空其他覆盖。
- [InvokeAI 的画板关联](https://github.com/invoke-ai/InvokeAI/blob/8adf6f21b26d5a4ef9f2eb53fcafe9e02bded5b3/invokeai/app/services/shared/database/queries/board_images.py#L45-L80)和[候选提交前核对](https://github.com/invoke-ai/InvokeAI/blob/8adf6f21b26d5a4ef9f2eb53fcafe9e02bded5b3/invokeai/frontend/webv2/src/workbench/canvas-engine/controllers/stagedResultController.ts#L78-L113)用于核对收藏、引用和正式采用的区别。固定来源与替换引用分成两个动作，采用前展示版本与影响范围。
- [ComfyUI 前端的输入整理](https://github.com/Comfy-Org/ComfyUI_frontend/blob/c8a88e2206941de15c1cf88285f3c4dc5a279ca1/src/stores/appModeStore.ts#L90-L118)按当前图结构检查输入引用。这里用模板暴露的字段和对象限制可编辑范围，后端再次拒绝越权图层和任意文件 ID。

## 回归

```sh
npm run test:api
npx --no-install vitest run src/pages/images/__tests__
npm run build
npm run check:bundle-size
npm run check:chunk-cycles
npm run check:css-layers
```

[资料与绑定单测](../../src/pages/images/__tests__/series-sheet.test.ts)覆盖导入、独立覆盖、素材匹配和撤销。[保存回归](../../src/pages/images/__tests__/series-document.test.tsx)覆盖连输和修订竞争。[浏览器脚本](../../scripts/browser/verify-image-series.mjs)由后端 `tests/acceptance/test_image_studio_web.py -k series` 驱动。检查两行六幅、素材切换仅新增一次行预检、单幅独立、下载与小屏恢复。后端从隔离库和文件存储读回交付物，核对图层和摘要。验收账号的真实模型小样另行核算。

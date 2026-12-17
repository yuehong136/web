# 主题工程开发指南

本指南面向修改 Web 组件、调色板和主题运行时的开发者。选择阅读层级、证据呈现或配色时，先看[AI 工作区视觉与交互设计](./design-system.md)。页面与组件的约定由 [Frontend · UI](../../docs/agent-guidance/frontend.md#ui) 维护，历史令牌名可查[迁移对照](./migration-guide.md)。

## 先定位改动层

| 现象或任务                   | 从哪里开始                                                                                                | 验证重点                                       |
| ---------------------------- | --------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| 一个引用按钮悬停时对比度过低 | 检查组件上的前景、底色、悬停和禁用样式                                                                    | 比较默认与悬停状态实际生效的颜色               |
| 所有引用在某个方案里都太淡   | 追踪 [`citation-*` 的取值](./semantic-tokens.ts)和[方案种子](./color-schemes.ts)                          | 同时检查该方案的选中行、链接和控件             |
| 不同方案的深色语法色都太暗   | 检查[色阶求解目标](./color-scales.ts)和 `code-bg`                                                         | 看代码背景上的实际语法色，回归全部方案         |
| 大字号下工具栏挤掉主操作     | 检查组件布局与[外观尺寸](./appearance.css)                                                                | 缩窄容器，组合紧凑模式和最大字号               |
| 刷新时先出现另一套配色       | 对照[首帧脚本](../../public/theme-init.js)、[偏好解析](./appearance.ts)和[样式表缓存](./scheme-sheets.ts) | 区分未命中缓存、脚本版本落后、异步加载失败     |
| 只有弹窗或图表颜色不对       | 查 [Portal 容器](../components/ui/portal-theme.ts)或 [JS 取值](../lib/design-tokens/token-values.ts)      | 比较根节点和实际渲染位置的作用域，再看重绘依赖 |

## 在组件里消费语义角色

### 从一个引用入口开始

下面用一个简化的[外观页引用按钮](../pages/settings/appearance/appearance-preview.tsx)说明前景、背景和展开状态的搭配。真实对话复用 [CitationChip](../components/chat/citation-chip.tsx)，让编号解析、键盘预览、来源选择和复制继续共用一份逻辑。

```tsx
import { Button } from '@/components/ui/button'

export function SourceToggle({
  label,
  expanded,
  panelId,
  onToggle,
}: {
  label: string
  expanded: boolean
  panelId: string
  onToggle: () => void
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="bg-citation-bg whitespace-normal text-citation-fg hover:bg-citation-bg-hover hover:text-citation-fg"
      aria-expanded={expanded}
      aria-controls={panelId}
      onClick={onToggle}
    >
      {label}
    </Button>
  )
}
```

调用方传入本地化的 `label`，并让 `panelId` 指向受控区域。`Button` 已处理焦点和禁用态。这里允许长标签换行，并同时指定悬停前景与背景，以免继承普通 ghost 按钮的悬停文字色。切换明暗或改主按钮颜色时，这个引用入口仍使用引用角色。

需要表达意图时，先选 `accent`、`ai`、`neutral`、`success`、`warning`、`danger` 或 `info`，再配对前景与底色。例如错误说明用 `text-danger-fg` 配 `bg-danger-soft`，必要时加 `border-danger-line`。实色操作用 `bg-danger-solid` 配 `text-danger-on-solid`，悬停底用 `hover:bg-danger-solid-hover`。混入任意透明度会改变实际背景，原配对的对比度结论也随之失效。

独立样式直接使用 `var(--color-角色名)`。需要 `@apply` 时用 `@reference` 引用 [`src/index.css`](../index.css)。Tailwind 从界面源码扫描完整类名，测试和文档里的字符串不参与生成。动态状态用字面量映射或组件变体。读写 Markdown 的组件还要按[排版样式入口](../styles/typography.css)加载 `.prose` 规则。

### 用控件契约驱动状态样式

优先使用共享组件已提供的变体和语义属性。例如引用当前项用 `aria-current`，可展开内容用 `aria-expanded`，键盘焦点用 `focus-visible`。原语替换后，检查实际渲染的节点及属性。下面三例说明为什么同一种状态不能套用同一个选择器。

| 组件                                                       | 样式需要匹配的节点                                                                                   | 交互检查                                                 |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| [Collapsible](../components/ui/collapsible.tsx)            | 展开的触发按钮有 `data-panel-open`，箭头用 `group-data-panel-open:rotate-180` 时父按钮也要有 `group` | Enter 和空格都能切换，箭头与内容同步                     |
| [Tabs](../components/ui/tabs.tsx)                          | 选中标签用 `data-active`，保留挂载的面板兼容 `data-state="inactive"`                                 | 方向键跳过禁用项，切换后旧面板离开可见区域，草稿仍在     |
| [SegmentedControl](../components/ui/segmented-control.tsx) | 单选项用 `data-checked`，辅助技术读取 `aria-checked`                                                 | Tab 进入选中项，左右键切换，Home 和 End 到达可用的首尾项 |

如果触发器通过 `render` 或 `asChild` 与现有控件组合，检查最终只有一个可操作元素，子元素和外层的事件、引用与可访问名称都生效。表单里的复选框和滑块尤其要试 Enter，避免误提交。

### 文字、密度和动效

[`appearance.css`](./appearance.css)提供界面、阅读、代码字体和 `--reading-line-height`。`html` 保留浏览器基准字号，正文与[字号工具类](./tailwind.css)各自按 `--text-scale` 计算。容器不要再整体放大一次。阅读风格、字体、行距和表格显示分别由 `data-reading`、`data-reading-font`、`data-line-spacing` 和 `data-table-view` 控制。更改默认值时同步首帧脚本、运行时归一化和 ScopedTheme。对话段落用裸 div，预览用 p，改排版时同时验证这两条路径。

控件使用 `--control-height`、`--row-height` 和 `gap-space-sm` 等尺寸。允许换行的区域优先考虑最小高度。

[正文排版](../styles/typography.css) 随富文本渲染器加载。段落、列表、引用和代码的阅读样式放在这层，避免登录与空白工作区加载用不到的全文样式。改动后要打开包含列表、代码和行内引用的真实回答，检查阅读字体与高对比规则。

回答结束后才用到的数据视图、提示与清单、目录和阅读器是一个[按需分包](../components/chat/answer-enhancements.ts)，回答开始输出或渲染出第一个表格、列表、引用时请求，到达之前显示原样 Markdown。首屏只带[正文样式](../components/chat/answer-reading.css)。新的回答增强放进这个分包，样式跟着组件文件走，不要写进正文样式，否则 Search、Agent、分享页和浮窗的首屏体积会超出预算。

`duration-(--motion-fast)` 用于轻量反馈，`--motion-menu`、`--motion-panel` 和 `--motion-page` 分别服务菜单、面板和整页过渡。浮层优先复用 [overlay-motion](../components/ui/overlay-motion.ts)。CSS 的 `motion-safe:` 与 `motion-reduce:` 已接入 `data-motion`。JS 动画在组件里读 [`useReducedMotionPreference()`](./use-reduced-motion.ts)，全局工具函数读 `prefersReducedMotion()`。这样用户手动减少动效时，滚动和动画能做出同样的选择。

## JS 绘制与局部主题

常规图表先用 [`useChartTheme()`](../components/charts/chart-theme.ts)。Canvas 等需要实际颜色字符串的渲染器可以直接读取类型化的令牌。

```ts
import { getCategoricalPalette, getTokenValue } from '@/lib/design-tokens'
import { useResolvedAppearance, useThemeScope } from '@/themes'

export function usePlotColors() {
  const global = useResolvedAppearance()
  const { preset, resolvedMode } = useThemeScope()?.appearance ?? global
  return {
    text: getTokenValue('fg', resolvedMode, preset),
    series: getCategoricalPalette(resolvedMode, 4, preset),
  }
}
```

- [静态 JS 产物](./token-values.generated.ts)提供内置方案的明暗色值，采用标准对比度与方案默认主操作。`custom` 从当前品牌种子生成。重绘依赖至少包含方案和明暗，在自定义方案下还要考虑种子本身变化。对需要跟随高对比或主按钮覆盖的 DOM 元素，优先让 CSS 变量直接生效。
- [`ScopedTheme`](./scoped-theme.tsx)会装载指定方案，其他维度继承父级。明暗覆盖用 `theme="dark"` 或 `theme="light"`。局部预览无需写全局偏好。自定义方案全局共用一份品牌种子。
- 弹层沿用 `usePortalContainer()` 提供的容器。原生模态对话框内的弹层还要检查容器是否在对话框内，参见 [Combobox](../components/ui/combobox.tsx)。只给浮层写 `data-theme` 无法恢复已离开的作用域。
- 对 [Widget 宿主覆盖](../pages/agent/share/widget-theme.css)等确实依赖 DOM 的场景，可在目标节点挂载后调用 [`readCssVar(name, fallback, element)`](../lib/design-tokens/read-css-var.ts)。先确认绘制库能解析该 CSS 色值。

第三方样式尽量在边界适配。表单默认样式见 [selection-controls.css](../styles/selection-controls.css)，画布连线与框选见 [overrides.css](../pages/agent/canvas/overrides.css)。[PDF 预览](../components/knowledge/document-preview/components/pdf-preview.css)保留原始纸面，外框跟随工作区。纸面标记的实际背景可能始终为白色，需单独检查深色模式下的选区。

## 修改种子、色阶和角色

### 从一个颜色追到生成物

以 `citation-fg` 为例。[语义角色](./semantic-tokens.ts)将它指向强调色第 11 阶，背景和悬停背景分别取第 3、4 阶。[色阶求解器](./color-scales.ts)在第 4 阶上求可读的第 11 阶明度。调整某个方案的强调色会连带改变引用、选中项和链接，评审时要在同一工作区一起看。

1. [`color-schemes.ts`](./color-schemes.ts)定义中性色调、强调色、AI 渐变三色相、默认主操作和浅色工作面。状态色与强调色接近时可以在方案内调整。纸蓝的 `info` 就有独立色相。
2. [`theme-sets.ts`](./theme-sets.ts)的 `seedTokens(seed, mode, contrast, action)` 生成 OKLCH 色阶与角色。第 1–2 阶用于背景，3–5 阶用于交互底，6–8 阶用于线条，9–10 阶用于实色，11–12 阶用于文字。实色上的字色单独求解。[色彩转换](./oklch.ts)会降低超出 sRGB 色域的彩度。
3. [CSS 生成器](./theme-css-generator.ts)写明暗基础块与高对比、主操作的差异覆盖。组合覆盖还会核对两组规则叠加后的结果。[JS 生成器](./theme-artifact-generator.ts)输出去重后的颜色表。[Tailwind 映射](./tailwind-theme-generator.ts)让完整角色名可用于工具类。

**新增内置方案。** 同步 `COLOR_SCHEMES`、`SCHEME_SEEDS`、[懒加载表](./scheme-sheets.ts)和[首帧白名单](../../public/theme-init.js)。`APPEARANCE_PRESETS` 自动附加 `custom`。[外观页](../pages/settings/appearance/appearance-page.tsx)按该列表生成选项，补齐[中文](../locales/zh-CN/appearance.ts)和[英文](../locales/en-US/appearance.ts)名称及说明。保留历史值映射，尤其 `paper` 已指向陶土，纸蓝使用独立的 `paperBlue`。

**新增语义角色。** 从 `SEMANTIC_TOKENS` 和 `buildSchemeTokens` 同时声明、赋值。补充真实消费方、相关的前景与背景测试。仅调整单个控件间距或状态时，先看共享组件是否已经支持。`--color-*` 命名空间只承载颜色。

**自定义方案。** [品牌色控件](../pages/settings/appearance/brand-scheme-section.tsx)把输入转换成 `accentHue`、`accentChroma`、`neutralChroma`。强调色彩度范围是 0.04–0.22，底色彩度范围是 0–0.03。拖动时只更新控件，提交时更新偏好。[运行时生成器](./custom-scheme.ts)复用同一套 CSS 规则，以生成版本和种子判断是否需要重建。连续键盘操作时保持滑块挂载。

## 首帧与偏好恢复

[`appearance.ts`](./appearance.ts)保存完整的 `appearance` 偏好。`setAppearance({ preset: 'pine', contrast: 'high' })` 合并指定维度。`useAppearance()` 返回用户选择，`useResolvedAppearance()` 额外给出实际明暗和减少动效的判断。`mode` 可以跟随系统，`motion` 可选跟随系统、减少或完整动效。切换时保持页面和 Provider 挂载，避免清空编辑内容。

| 时点         | 发生什么                                                                                       | 调试时看什么                                                                              |
| ------------ | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| 首次绘制前   | `theme-init.js` 读取偏好、写根属性，尝试安装同方案的缓存样式表                                 | `appearance-scheme-css` 只保留当前非默认方案的 CSS 和版本                                 |
| 应用启动     | [根入口](../entrypoints/render-root.tsx)初始化外观。默认墨随主样式表到达，其他内置方案按需加载 | 未安装时先有默认令牌兜底。`whenSchemeReady()` 为主题就绪最多等待 1.5 秒，其他启动条件独立 |
| 切换方案     | 新表就绪后应用到根节点，已过期的缓存表可原位替换                                               | 快速切换时，先选方案的迟到响应不能覆盖最新选择                                            |
| 切回初始方案 | 复用首帧安装的表和原始 CSS，重新写回单条缓存                                                   | 试「纸蓝 → 刷新 → 松墨 → 纸蓝 → 刷新」，再切回墨检查缓存清除                              |

[配色选择器](../pages/settings/appearance/reading-choices.tsx) 使用具名 radio。每个样例用 `ScopedTheme as="span"` 显示候选方案，勾选表示当前选择，吸管标识自定义配色。新方案加入预设清单即可出现在普通选项中。调整前三项只改展示顺序，持久化继续使用方案标识。切换后同时核对选中标记、候选样例与实际示例对话。

存储受限时，当前页面仍可应用偏好。样式表下载失败或浏览器不支持可构造样式表时，界面可能使用默认配色。定位问题时分别核对根属性、已安装的样式表和最终计算色值。

## 验证与排查

在 Web 仓库根目录按影响范围执行。完整选择标准见[验证矩阵](../../docs/agent-guidance/verification.md#scope)。

### 调色板或生成器

```bash
npm run build:themes
npm run test:design-tokens
git status --short -- src/themes
```

核对 `schemes/*.css`、`scheme-sheets.generated.ts`、`token-values.generated.ts` 和 `tailwind-tokens-*.generated.css` 的变化，新方案文件可能尚未跟踪。生成脚本会清理不在注册表里的样式表，避免在 `schemes/` 存放手写文件。生成物随源文件一起提交。

[对比度测试](../lib/design-tokens/__tests__/semantic-contract.test.ts)遍历内置方案、明暗、对比度与主操作组合，另采样品牌色的色相、彩度和底色色调。登记的文字配对至少达到 4.5∶1，焦点线和指定图形配对至少达到 3∶1。深色下部分强调文字和语法色有更高的回归门槛。发生失败时先按报出的角色组合排查。新加的透明叠层、图片背景和焦点裁切仍要实看。[令牌引用检查](../lib/design-tokens/__tests__/token-closure.test.ts)另查未定义角色和缺少消费方的角色。

### 偏好、首帧或作用域

```bash
npm exec -- tsx --tsconfig tsconfig.app.json --test \
  src/themes/__tests__/appearance-bootstrap.test.ts \
  src/themes/__tests__/tailwind-migration.test.ts
npm exec -- vitest run \
  src/themes/__tests__/appearance.test.ts \
  src/themes/__tests__/appearance-store-migration.test.ts \
  src/themes/__tests__/scheme-sheets.test.ts \
  src/themes/__tests__/scoped-appearance.test.tsx \
  src/components/ui/__tests__/appearance-integration.test.tsx \
  src/pages/settings/appearance/__tests__/appearance-page.test.tsx
```

### 按需加载与实际体验

```bash
npm run build
npm run check:chunk-cycles
npm run check:css-layers
npm run check:bundle-size
npm run profile:routes
```

比较同一构建条件下的路由静态依赖，确认默认入口没有引入其他方案的 CSS。路由体积不等于网络耗时。涉及首屏性能时，按验证矩阵补跑性能检查。

工作区流程可用 `npm run test:browser` 做受控浏览器回归。外观改动还要在 `/settings/appearance` 和受影响的真实页面按[评审场景](./design-system.md#评审时实际做一遍)检查明暗、缩放、键盘和中英文。记录哪些观察来自示例数据，哪些来自真实业务内容。

# 前端前沿性审计与改造记录（2026-12-25）

范围是整个 Web 前端，不含 `src/pages/creative/`（当时有其他会话在改）。先由 9 路审计对照真实界面、源码和外部产品提出 107 条问题，再由另一批复核逐条查证：66 条属实，41 条部分属实并已更正，没有完全不成立的。合并重复、拆开只做了一半的之后是 94 个问题，已经改了三轮：

| 状态                 | 数量 |
| -------------------- | ---- |
| 已改                 | 50   |
| 待做，纯前端可以完成 | 35   |
| 等后端               | 6    |
| 不建议做             | 3    |

界面问题的旧清单见 [2026-11-23 计划](ai-workbench-ui-plan-2026-11-23.md)，这里只记录当时还成立、或它没有覆盖的问题。

**验证到什么程度。** 绘画全流程的 6 个场景用最终版本在真实后端上走通过。智能体草稿的保存、日志、上传和单步调试也在真实后端上走通过，那是第二轮改完的时候。其余界面只用模拟接口验证，包括知识库、文档预览、聊天和搜索。没有在 Safari、Firefox、真实触屏、真实输入法和读屏软件上试过。

## 已经改了什么

**对话。** 首页的会话移到页面之外，离开后回答继续生成，回来时草稿、排队和滚动位置都在，换账号时清空。生成期间可以排队、编辑、移除，或停下来先发某一条，Esc 停止。重新生成会先说明要删掉几轮，中途停止或失败时恢复原样。首页和探索页可以选中回答里的一段文字追问。回答里的多张图片合成一条可滑动的图片条，图注写明引用编号和文档。单位一致的表格列画在同一张图里对比。深度研究的过程是中英文步骤，收起时也看得到正在查什么。

**智能体画布。** 撤销、重做、复制粘贴和快捷键；可搜索的节点选择器，能在连线中间插入；注释可编辑、可缩放；保存状态始终可见，离开时会询问。节点配置停靠在右栏，不再盖住画布。大流程打开就能看全，右下角有小地图。运行后标出走过的连线，节点面板显示上次的输入、输出、错误和耗时。发布前列出可能出错的节点，不阻止发布。

**智能体提问。** 没作答的数字题和是非题不再按 0 和“否”提交；必填题没答不能提交；选项可以用数字键选；提交后折成摘要。填到一半关掉面板，答案和正在上传的文件都还在。

**引用与搜索。** 点引用在旁边打开原文，翻到所引的页并标出段落；Markdown、TXT、Word、CSV 按文字查找，PPT 定位到幻灯片，找不到时明确说明。所有 PDF 预览共用一套阅读工具栏。搜索会话在应用内离开后保留，整页只有一套证据编号。

**知识库。** 上传在右下角的队列里进行，每个文件单独显示进度、可取消和重试；文件和文件夹能拖到文档页任意位置。翻页时旧内容留在原处；搜索、筛选、排序和页码写进网址；启用开关立即响应。设置页显示未保存状态，离开前询问。宽屏下分段编辑停靠在原文旁边，可以连续“保存并下一条”。知识图谱可以搜索实体、按类型筛选、突出相邻实体，并有能用键盘操作的实体列表。

**平台。** ⌘K 能搜到设置页、智能体和连接器，也可以直接提问。设置菜单由一份登记表驱动，可以筛选，某一页出错不影响菜单。API 文档的类型和请求示例按结构生成。自动填表保留手填的值，AI 的不同答案只作建议，整次填写可以撤销。

**图片与短片。** 看图支持指针处缩放、拖动和左右翻看；绘制中的图先占好位置；短片页改成画面网格。切换页面后，绘画和短片草稿、已选的图片都还在，没传完的图会继续上传。

**基础组件。** 弹窗统一了焦点圈定、焦点返回和离场动画；修好了折叠动画和数字输入；提示消息、标签页、分段控件和上传区换成新样式。标签输入可以用退格删除，粘贴的列表自动拆开。

**体积。** HTML 报告和 PPT 预览只打包用得到的图表，画布的节点选择器延迟加载，单处使用的样式移出公共样式表。预算没有上调。智能体首屏最紧，用了 98%。

**顺带修好的旧问题。** 代码节点的输出改名后，保存时会同时带上默认的 `result`，而后端只接受一个业务输出，运行会报错；现在只保存用户起的名字。以前已经存成两个输出的节点不会自动清理，在表单里再改一次名即可。英文和韩文界面里，保存智能体、删除连接器等提示不再是中文。

### 行为有变化，合并前请留意

- 智能体提问里没作答的选填数字题和是非题，现在提交空值，以前是 0 或“否”。读后端代码会直接继续，还没用真实流程确认。
- 没选模型的智能体节点，表单和卡片现在显示“选择模型”，以前显示成已选默认模型，而这样的节点运行时会失败。
- 选中追问时，引用写在消息正文里，知识库检索也会带上这段文字。
- 探索页有附件上传失败时不能发送，和首页一致；以前会不带文件直接发出去。
- 画布锁定后，撤销和重做也一起停用。
- 后端标明知识图谱不分方向，所以关系显示为“关联”，不画箭头。

## 接下来怎么做

第三轮合并后，把 73 个路由按 5 种语言、主题和宽度的组合各打开了一遍。下面按遇到的人数排序，是现在仍显旧的地方。

| 位置                 | 现状                                                     | 建议                                                     |
| -------------------- | -------------------------------------------------------- | -------------------------------------------------------- |
| 手机上的页面标题栏   | 标题被挤到按钮上方，头部占两到四行                       | 只留标题和一个主按钮，其余收进“更多”                     |
| 智能体列表的筛选区   | 有给开发者用的“精确匹配画布类型”文本框，手机上叠成好几行 | 并入“类型”菜单，手机上合成一个筛选按钮                   |
| 知识库新建和设置表单 | 字段名在左、控件在右，帮助图标很多，说明是长段文字       | 字段名放到控件上方，分成基本、解析、检索三组，高级项收起 |
| 智能体分享与嵌入弹窗 | 出现 beta、shared_id 等内部说法，没有令牌时是两个空框    | 没有令牌时只给“创建访问令牌”，有了之后先给链接和复制     |
| 画布右侧概览栏       | 一列样式相同的按钮，分不出主次                           | 发布和分享移到顶部，其余收进一个菜单                     |
| 记忆库各子页         | 成叠的提示条，用语偏工程，时间直接显示接口原文           | 每页一句说明，不支持的功能不出现在导航里                 |
| 知识编译页           | 像未排版的文档：普通链接、原生折叠三角、文字翻页         | 左侧主题、右侧正文的阅读布局                             |
| 新建和导入弹窗       | 各做各的，导入用浏览器原生文件框                         | 统一一套类型卡片和一个拖放上传区                         |
| 数据源详情页         | 状态出现三次，长表单没有分组                             | 顶部一条状态加“立即同步”，配置分成连接、范围、频率       |
| 手机上的日志表格     | 状态列藏在屏幕外，只能横向拖动                           | 窄屏改成两行卡片                                         |

再往后是两块要拆成多次交付的功能：

1. **活动中心。** 首版只接图片、短片和知识图谱生成；解析和智能体运行要等后端提供汇总接口。
2. **连接器目录。** 随包附带十几个常用服务，按域名显示品牌图标，列表显示真实的测试结果。工具开关现在不能做：后端会保存，但运行时不生效。

其余待做项见下面的清单。韩文界面仍大量回退到英文，API 文档的接口名称只有中文，需要另行补译。

### 已知的小问题

- 分享页提问表单里的文件题走需要登录的上传接口，未登录的访客很可能传不上去；只读了代码，没有实测。
- 知识库粘贴关键词时一律按逗号拆分，“1,000”会变成两个标签；手动输入不受影响。
- 首页点“新对话”后，键盘焦点没有进输入框。
- `embla-carousel-react` 已经没有代码使用，还留在 `package.json` 里。

### 等后端

| 事项                   | 需要的接口                                       |
| ---------------------- | ------------------------------------------------ |
| 追问建议               | 能看到回答内容的建议接口；现有接口只会改写原问题 |
| 真实分块预览           | 返回前去掉图片，且取消请求时能停止解析           |
| 知识库页内提问         | `/sessions/ask` 接受网页登录会话                 |
| 个性化说明             | 按用户存储；前端不允许把提示词写进本地存储       |
| 通行密钥、注册密码规则 | 登录接口和统一的最短长度                         |
| 自然语言生成流程       | 专用生成接口；它依赖的发布前检查已经有了         |

### 不建议做，以及已经否决的方案

- **不重写产物面板。** 会产出文件的是智能体对话，那里没有这个面板；先补 Markdown 渲染和代码高亮即可。
- **不更换 PDF 库。** 现有版本已能支持页码、缩放和跳转。
- **不缩短自动保存间隔。** 后端只保留最近 20 个未发布版本，存得太勤会挤掉早先的版本。
- **不在这一轮升级路由、Monaco 和 React Compiler。** 用户感受不到，适合单独安排。
- **不做内嵌交互协议和旁支对话。** 排队和引用追问能覆盖大部分需要。

## 完整清单

级别按复核结果，5 最高。规模 S 约为一两个文件，XL 需要拆成多次交付。

### 对话

| 状态   | 级别 | 规模 | 问题                                                                             | 编号                                                                 |
| ------ | ---- | ---- | -------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| 已改   | 5    | L    | 首页正在生成的回答一离开页面就中断，未保存的对话整段消失                         | `chat-home-run-lost-on-navigation`、`baseline-run-registry-activity` |
| 已改   | 5    | L    | 探索页重新生成早先的回答，会直接删掉后面所有轮次；首页正常完成的回答不能重新生成 | `chat-regenerate-truncates-thread`、`baseline-answer-versions`       |
| 已改   | 4    | M    | 生成期间按 Enter 没有反应，不能排队或停下改问，Esc 也不能停止                    | `chat-no-queue-while-running`、`baseline-message-queue`              |
| 已改   | 4    | M    | 探索页的话题点一下就永久删除，没有确认                                           | `code-undoable-delete`                                               |
| 已改   | 4    | M    | 智能体等待输入时，没作答的数字题和是非题会按 0 和“否”提交                        | `baseline-questionnaire`                                             |
| 已改   | 3    | M    | 选中回答里的一段文字后，不能就这一段追问                                         | `chat-no-selection-ask`、`baseline-selection-ask`                    |
| 已改   | 3    | M    | 回答里的图片用两套轮播重复展示，手机上箭头移出屏幕                               | `chat-image-carousel-offscreen`                                      |
| 已改   | 3    | M    | 回答里的图表一次只能看一列数据，不能多列对比                                     | `chat-answer-chart-single-series`                                    |
| 已改   | 3    | M    | 深度研究过程是未翻译的英文日志，收起时看不到进行到哪一步                         | `chat-research-log-raw`                                              |
| 已改   | 3    | L    | 探索页设置面板点“取消”不会撤销修改，之后再保存会把它们写进应用                   | `chat-settings-panel-duplicate`                                      |
| 待做   | 3    | L    | 探索页有一个“开发中”的标签和一个永远禁用的按钮，刷新后回到起点                   | `chat-explore-shell-placeholder`                                     |
| 待做   | 4    | L    | 产物面板只能看源码：Markdown 不渲染，HTML 没有预览与代码切换                     | `baseline-artifact-workspace`、`chat-artifact-panel-frozen`          |
| 待做   | 3    | M    | 语音输入只在搜索页，说完一段才出字                                               | `baseline-live-dictation`                                            |
| 等后端 | 3    | M    | 回答结束后没有追问建议；现有接口只会改写原问题，做好需要后端                     | `baseline-composer-predictions`、`chat-no-follow-up-suggestions`     |
| 待做   | 2    | L    | 输入框的 @ 会把焦点移到弹层，也没有斜杠命令                                      | `chat-composer-plain-textarea`                                       |
| 不做   | 2    | L    | 回答里没有可点选、可计算的内嵌界面；需要后端定协议                               | `baseline-inline-ui`                                                 |
| 不做   | 2    | L    | 长对话没有旁支提问；排队和引用追问能覆盖大部分需要                               | `baseline-side-chat`                                                 |

### 引用、搜索与图谱

| 状态   | 级别 | 规模 | 问题                                                     | 编号                                               |
| ------ | ---- | ---- | -------------------------------------------------------- | -------------------------------------------------- |
| 已改   | 5    | L    | 点引用只能在新标签打开原文第 1 页，不翻页、不高亮        | `evidence-citation-locate`                         |
| 已改   | 5    | M    | 离开搜索页，研究过程就丢失                               | `evidence-search-session-lost`                     |
| 已改   | 4    | M    | PDF 预览没有页码、缩放和高亮跳转                         | `evidence-pdf-reader`、`code-pdf-viewer`           |
| 已改   | 4    | S    | PDF 高亮用第 1 页的尺寸换算所有页，遇到横向页会画错位置  | `evidence-pdf-highlight-scale`                     |
| 已改   | 4    | L    | Word、Markdown、CSV 的引用不能定位到原文                 | `evidence-office-locate`                           |
| 已改   | 4    | M    | 摘要和片段的编号互不对应，看不出片段是否被引用           | `evidence-search-dual-numbering`                   |
| 已改   | 4    | L    | 知识图谱没有搜索、图例和邻域聚焦，显示不全时也不说明     | `evidence-graph-explorer`                          |
| 待做   | 3    | L    | 思维导图点节点没有后续动作，每次打开都重新生成           | `evidence-mindmap-readonly`、`code-mindmap-xyflow` |
| 已改   | 3    | M    | 图谱详情直接显示数据库字段，合并后的描述还带着分隔符     | `evidence-graph-details`                           |
| 待做   | 3    | M    | CSV 预览把所有行放进普通表格，表头被强制大写，也不能搜索 | `evidence-tabular-grid`                            |
| 待做   | 3    | M    | 代码、日志、音频和邮件不能预览，旧版 PPT 打开失败        | `evidence-format-coverage`                         |
| 待做   | 3    | M    | Excel 预览不能查找、复制；引用定位需要后端给出坐标       | `code-excel-preview`                               |
| 等后端 | 2    | L    | 搜索应用的分享页只有功能说明，访客不能提问               | `evidence-share-dead-end`                          |

### 智能体与应用搭建

| 状态   | 级别 | 规模 | 问题                                                                         | 编号                                                        |
| ------ | ---- | ---- | ---------------------------------------------------------------------------- | ----------------------------------------------------------- |
| 已改   | 5    | L    | 画布没有撤销、重做、复制粘贴和快捷键，误删只能重做                           | `builder-canvas-history`                                    |
| 已改   | 5    | S    | 提示词编辑器不能撤销，清空或被 AI 替换后找不回来                             | `builder-prompt-undo`                                       |
| 已改   | 5    | M    | 离开编辑器会丢失修改，保存失败也看不到                                       | `builder-save-guard`                                        |
| 已改   | 4    | M    | 添加节点不能搜索，也不能在连线中间插入                                       | `builder-node-picker`                                       |
| 已改   | 3    | M    | 画布注释放上去就不能编辑、改名和缩放                                         | `builder-note-node`                                         |
| 已改   | 4    | L    | 节点配置、运行、单步调试三个抽屉互相叠压，盖住画布                           | `builder-docked-inspector`                                  |
| 已改   | 4    | L    | 运行后画布上看不到走过的路径和节点结果，单步调试跑的是保存前的旧配置         | `builder-last-run`                                          |
| 已改   | 4    | M    | 大流程打开后看不全，也没有小地图                                             | `builder-canvas-viewport`                                   |
| 待做   | 2    | M    | 画布没有自动整理布局；官方模板没有循环容器可供验证，便签也看不出属于哪个节点 | `builder-canvas-viewport`                                   |
| 已改   | 4    | M    | 代码节点切换语言会覆盖已写的脚本                                             | `builder-code-editor`                                       |
| 已改   | 4    | M    | 发布前没有检查清单，缺模型、断线、失效变量要等运行报错才发现                 | `builder-checklist`                                         |
| 待做   | 3    | M    | 应用搭建的提示词仍是文本框，与智能体的变量编辑器是两套                       | `builder-prompt-editor-unify`、`code-studio-prompt-lexical` |
| 等后端 | 3    | XL   | 不能用自然语言生成流程；要先有检查清单和整理布局，并需要后端                 | `builder-workflow-copilot`                                  |
| 不做   | 1    | M    | 代码编辑器再升级就必须换加载方式；现在工作正常，属于维护事项                 | `code-monaco-amd`                                           |

### 知识库与记忆

| 状态   | 级别 | 规模 | 问题                                                               | 编号                                               |
| ------ | ---- | ---- | ------------------------------------------------------------------ | -------------------------------------------------- |
| 已改   | 4    | L    | 上传必须停在弹窗里等，进度只有 0 和 100 两档                       | `knowledge-upload-tray`                            |
| 已改   | 4    | L    | 文档表翻页时整表消失，搜索、筛选和页码不进网址，返回就丢           | `knowledge-documents-table`、`code-list-state-url` |
| 已改   | 3    | M    | 启用开关要等服务器往返，一行在写入时整张表都变灰                   | `code-optimistic-toggles`                          |
| 已改   | 3    | M    | 知识库列表看不出哪个在解析、哪个有失败                             | `knowledge-list-health`                            |
| 已改   | 4    | M    | 编辑切片时抽屉盖住原文，误按 Esc 会丢掉草稿                        | `knowledge-chunk-editor-docked`                    |
| 已改   | 4    | M    | 知识库设置没有未保存提示，也不说明已有文档仍按旧参数               | `knowledge-settings-dirty-reparse`                 |
| 待做   | 4    | L    | 知识库里不能直接提问；页内回答需要后端放开认证，前端可先做跳转入口 | `knowledge-overview-ask`                           |
| 待做   | 3    | L    | 新建知识库要先建库，换一页再加文件                                 | `knowledge-source-first-create`                    |
| 等后端 | 3    | L    | 分块参数旁是静态示意图；真实预览对 PDF 需要后端先修                | `knowledge-live-chunk-preview`                     |
| 待做   | 3    | L    | 检索测试的参数盖住结果，不能和上一次对比                           | `knowledge-retrieval-playground`                   |
| 待做   | 3    | L    | 知识编译生成的百科没有阅读界面                                     | `knowledge-compilation-wiki`                       |
| 待做   | 3    | M    | 记忆库列表上没有内容搜索入口，改一句话步骤多                       | `knowledge-memory-readable`                        |
| 待做   | 2    | M    | 技能详情看不出版本之间改了什么                                     | `knowledge-skill-detail`                           |

### 平台、设置与账号

| 状态   | 级别 | 规模 | 问题                                                  | 编号                                                      |
| ------ | ---- | ---- | ----------------------------------------------------- | --------------------------------------------------------- |
| 已改   | 4    | M    | ⌘K 搜不到设置页、智能体和连接器，输入问题只得到空结果 | `platform-command-palette-intent`、`baseline-palette-ask` |
| 已改   | 4    | M    | API 文档会显示错误的参数类型，示例缺请求体            | `platform-api-docs-reference`                             |
| 已改   | 3    | M    | 设置菜单不能搜索，某一页出错时整列菜单消失            | `platform-settings-registry-readiness`                    |
| 已改   | 4    | L    | 自动填表会覆盖手填内容，AI 漏掉的字段还会被清空       | `platform-autofill-review`                                |
| 待做   | 4    | XL   | 没有全局活动中心，长任务离开页面就看不到进度和失败    | `platform-activity-center`                                |
| 待做   | 4    | XL   | 连接器页图标全一样，看不到真实的连接结果，也没有目录  | `platform-mcp-connector-directory`                        |
| 待做   | 3    | M    | 普通成员也能看到管理菜单，点进去才知道没有权限        | `platform-admin-single-identity`                          |
| 待做   | 3    | L    | 数据源列表看不到同步结果，连接器目录不能搜索          | `platform-datasource-sync-first`                          |
| 等后端 | 3    | M    | 没有“告诉助手我是谁、怎样回答”的设置；需要后端存储    | `platform-personalization`                                |
| 等后端 | 2    | L    | 没有通行密钥；注册密码规则也要和后端一起定            | `platform-auth-passkey`                                   |
| 待做   | 2    | S    | 没有快捷键总览，后退和前进的键位没有写出来            | `platform-shortcuts-sheet`                                |

### 图片与短片

| 状态 | 级别 | 规模 | 问题                                               | 编号                                           |
| ---- | ---- | ---- | -------------------------------------------------- | ---------------------------------------------- |
| 已改 | 4    | M    | 大图只能点 ±50%，滚轮、双指、拖动和方向键都无效    | `media-image-viewer`、`media-pan-zoom-surface` |
| 已改 | 4    | L    | 短片页是文字任务列表，看不到画面                   | `media-video-library-rewrite`                  |
| 已改 | 3    | M    | 生图等待时是一行转圈文字，出图时整个画廊跳动       | `media-pending-tiles`                          |
| 已改 | 3    | M    | 画廊里的图不能拖进输入框当参考图                   | `media-reference-interaction`                  |
| 已改 | 4    | L    | 切换页面会丢掉绘画和短片草稿                       | `media-workbench-url`                          |
| 待做 | 3    | M    | 绘画和短片的作品没有网址，不能分享或刷新后回到原处 | `media-workbench-url`                          |
| 待做 | 3    | L    | 短片创作是后台表单式布局，与绘画页脱节             | `media-video-composer`                         |
| 待做 | 3    | L    | 同一批图片拆成多张重复提示词的卡片                 | `media-gallery-batches`                        |
| 待做 | 3    | L    | 圈完选区要回到底部输入框写要求，也没有画笔快捷键   | `media-inpaint-in-place`                       |
| 待做 | 3    | L    | 剪辑时间线不能滚轮缩放，裁剪时画面不跟着变         | `media-timeline-direct-manipulation`           |
| 待做 | 2    | M    | 播放短片前要整段下载，关掉再开又重新下载           | `media-video-streaming`                        |
| 待做 | 2    | M    | 对比只能两张，尺寸不同就不能重叠比较               | `media-compare-nup`                            |

### 基础组件与工程

| 状态 | 级别 | 规模 | 问题                                                     | 编号                                                                                                                  |
| ---- | ---- | ---- | -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| 已改 | 4    | L    | 弹窗有五套实现，约一半焦点会漏到遮罩后面，关闭没有动效   | `primitives-dialog-engine`                                                                                            |
| 已改 | 4    | S    | 数字输入一边打一边强行改数，输入 1000 会变成别的值       | `primitives-number-field`                                                                                             |
| 已改 | 3    | S    | 折叠面板和手风琴的展开动画一直是坏的                     | `primitives-disclosure-motion`                                                                                        |
| 已改 | 3    | M    | 上传区占掉半个弹窗，放下文件后仍显示拖拽中的样子         | `primitives-upload-surface`                                                                                           |
| 已改 | 3    | M    | 提示消息盖住页面主按钮，弹窗打开时被压在遮罩下面         | `primitives-toast-feedback`                                                                                           |
| 已改 | 2    | S    | 标签页和分段控件切换时没有滑动的选中块                   | `primitives-segmented-indicator`                                                                                      |
| 待做 | 3    | L    | 多处页面仍用居中转圈加载                                 | `primitives-page-loading`                                                                                             |
| 已改 | 3    | S    | 标签输入不能退格删除，粘贴列表不拆分                     | `primitives-tag-input`                                                                                                |
| 待做 | 3    | L    | 头像只能用鼠标裁剪并输出小图，知识库头像可能存不进去     | `primitives-identity-studio`                                                                                          |
| 待做 | 2    | L    | 页面和视图切换没有过渡；已有的列表与输入框动效要避免叠加 | `primitives-view-transitions`、`code-view-transitions`、`platform-route-view-transition`、`baseline-view-transitions` |
| 待做 | 2    | L    | 数据表没有列头排序和方向键移动                           | `primitives-data-table`                                                                                               |
| 待做 | 2    | M    | 手机侧栏和抽屉不能滑动关闭                               | `primitives-touch-drawer`                                                                                             |
| 待做 | 1    | M    | 路由仍从 v8 已删除的 react-router-dom 导入               | `code-react-router-8`                                                                                                 |
| 待做 | 1    | L    | React Compiler 还没试点                                  | `code-react-compiler`                                                                                                 |

## 主要参考

- 产品与文档：[ChatGPT 更新记录](https://help.openai.com/en/articles/6825453-chatgpt-release-notes)、[Claude 连接器目录](https://support.claude.com/en/articles/11724452-use-the-connectors-directory-to-extend-claude-s-capabilities)、[NotebookLM](https://blog.google/technology/google-labs/notebooklm-deep-research-file-types/)、[Google Flow](https://blog.google/innovation-and-ai/models-and-research/google-labs/flow-updates-february-2026/)、[Linear Inbox](https://linear.app/docs/inbox)、[n8n 快捷键](https://docs.n8n.io/keyboard-shortcuts/)、[Cursor 更新记录](https://cursor.com/changelog)
- 开源实现：[assistant-ui](https://github.com/assistant-ui/assistant-ui)、[LobeHub](https://github.com/lobehub/lobehub)、[Open WebUI](https://github.com/open-webui/open-webui)、[LibreChat](https://github.com/danny-avila/LibreChat)、[Dify](https://github.com/langgenius/dify)、[RAGFlow](https://github.com/infiniflow/ragflow)、[Onyx](https://github.com/onyx-dot-app/onyx)、[InvokeAI](https://github.com/invoke-ai/InvokeAI)、[Cherry Studio](https://github.com/CherryHQ/cherry-studio)、[shadcn/ui](https://github.com/shadcn-ui/ui)
- 官方文档：[React 19.3](https://react.dev/blog/2026/09/09/react-19-3)、[ViewTransition](https://react.dev/reference/react/ViewTransition)、[Base UI](https://base-ui.com/react/overview/releases.md)、[React Flow 示例](https://reactflow.dev/examples)

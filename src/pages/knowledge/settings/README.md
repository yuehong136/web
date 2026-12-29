# 知识库分块设置读写契约

知识库设置页通过 `GET /api/v1/datasets/{id}` 读取详情，通过
`PUT /api/v1/datasets/{id}` 保存。页面消费 `KnowledgeBase` 领域模型，
传输字段由 `src/api/knowledge.ts` 统一映射；组件不直接依赖 Dataset DTO。

| 详情字段          | 页面字段    | 用途             |
| ----------------- | ----------- | ---------------- |
| `document_count`  | `doc_num`   | 文档统计         |
| `chunk_count`     | `chunk_num` | 分块统计         |
| `embedding_model` | `embd_id`   | 嵌入模型选择     |
| `chunk_method`    | `parser_id` | 分块配置组件选择 |

分块配置的表单校验与映射由 `src/types/knowledge-form.ts` 和
`src/pages/knowledge/settings/knowledge-settings-form-values.ts` 管理。
通用分块的文本块大小、父子分块开关、子分隔符及重叠比例均须经过校验后进入请求体。
重叠比例存储为 0–0.3 的小数，界面显示为 0–30%。

## 页面结构

表单是一列，分三组：基本信息、解析、检索（`GeneralForm`、`ParsingForm`、`RetrievalForm`）。
`SettingsLayout` 提供分区索引：宽屏在右侧跟随滚动，窄屏收成顶部菜单，分界由容器宽度决定。

字段用 `src/components/forms/stacked-field.tsx`：名称在上，控件在下，名称说不清时加一行说明，
长说明放进「了解更多」。文案键约定：`xxx` 是名称，`xxxHint` 是一行说明，`xxxTooltip` 是长说明。

少用的选项放进 `AdvancedOptions`，默认收起，收起的行写明哪些值与 `getDefaultFormValues()` 不同。
新增选项时要同时登记到 `options`，否则改动不会出现在这一行里：

- `when` 指向决定它是否生效的开关，开关关闭时不列出。
- `standard` 列出与默认等价的值，例如后端给新知识库写入的 RAPTOR 提示词。
- 收起时字段仍留在页面里（`hiddenUntilFound`），值不会丢，页面内查找可以展开它；
  保存被某个选项拦下时自动展开并定位到该字段。
- 单个文档的解析对话框（`ParserFieldScope`）复用这些字段，直接平铺，不收起。

分块方法用卡片选择（`ParserPicker`），示意图在 `parser-art.tsx`，每个框代表一个文本块。
卡片只列工作空间提供的方法。没有人调整过顺序时，常见的文档类型排在前面；调整过就按服务端的顺序。
新增方法时补上图形、`knowledge.settings.parsers` 文案和 `PARSERS` 中的位置。
已保存但不再提供的方法原样保留并显示名称，选择其他方法之后才会替换。

后端浏览器验收依赖 `form#kb-settings-form`、`textarea[name="description"]`，
以及「建议文本块大小」标签的父元素内包含数字输入框，改版时保留。

## 创建

`src/pages/knowledge/create/` 可以在创建时一并放入文件。文件只在内存里，知识库创建成功后交给
`uploads/upload-store.ts` 的队列；创建失败时文件和表单都保留，切换租户时一起清空。
拖入的文件夹要逐个读取，点击创建时可能还没读完：创建不等它，读完的文件随后进入同一知识库的
队列，页面已经离开也一样。这一批里已有的文件不会再传一次；其间换了账号，就不再上传。

解析方式在创建时选定：内置方法（默认通用）或一条数据管道，请求里只带其中一个。

## 内置分块方法

创建知识库、知识库设置和文档分块弹窗从 `GET /api/v1/pipelines?type=builtin` 读取
`canvas` 和 `total`。目录行里的 `id`、`title` 和 `enabled` 决定可用方法，行数与总数不符时允许重试。
选择器无需下载每条流程定义。单个内置模板可通过 `GET /api/v1/pipelines/{id}` 读取 `dsl`，不开放用户画布。
可选项还要满足租户的 `parser_ids` 和源文件格式要求。
租户指定方法时按其顺序展示，并保留自定义名称。未指定时按内置顺序显示服务端提供的方法。
方法名称统一取自 `knowledge.documents.parserNames`。
文档弹窗只列出源文件支持的方法。例如 PDF 可以选论文，Markdown 只列通用和问答，
纯文本、CSV 和 Excel 可在引擎支持时选标签。未知扩展名只提供通用分块。
禁用项、未知方法和旧版 `knowledge_graph` 不能新选。清单加载失败可重试，保留当前草稿。
`general` 与 `naive` 在表单中共用通用配置。新选时提交 `naive`，仅修改其他字段时
不改写已有的 `general` 或清单外方法。自定义流水线继续通过独立的流水线目录选择。

## 父子分块

- 详情优先读取 `parent_child` 中明确提供的开关和分隔符，缺少的字段从
  `enable_children` 和 `children_delimiter` 回填。空对象仍允许读取旧扁平配置。
- 保存时嵌套与扁平开关一致。关闭时发送 `parent_child.use_parent_child=false`、
  `enable_children=false` 和 `children_delimiter=""`，避免合并时复用上一次的开关或分隔符。
  后端保存后返回空 `parent_child`、关闭的扁平开关和空分隔符。重新打开时开关保持关闭，
  表单用换行符作为下一次启用的初始值。
- 配置默认值保留明确的 `false`，包括 RAPTOR、GraphRAG 和自动元数据开关。

## GraphRAG NER

方法选择支持 Light（默认）、General 和 NER。NER 使用后端本地中英文 spaCy 模型，
按句子共现建立关系；内容语言来自知识库 `language`，产品界面语言不改变 NLP 模型。
保存通过 `parser_config.graphrag.method=ner`，重载和文档配置详情须保留 NER 标识。
提取本身不调用 LLM，描述汇总、实体归一化和社区报告仍可能调用租户模型。

## 名称校验

创建、快速编辑与设置保存复用 `src/lib/knowledge/name.ts`：去除首尾空白后非空，
最多 128 个 UTF-8 字节。支持中文、空格、数字开头及标点，清除历史 100 字符与
字母开头规则。字节预算与 MultiRAG 创建服务一致；重复名称与具体存储引擎约束
仍由服务端决定，Web 不预设额外字符规则。

## 其他契约边界

自动元数据字段仍为 `parser_config.metadata`；内置字段为 `built_in_metadata`。
分块保存必须保留 metadata，省略的内置配置由后端合并保留。
通用分块的「自动元数据」可选择文件名（`file_name`）和解析时间（`update_time`），
分别保存为 string 和 time 类型。启用后，解析时无需调用模型即可写入这两项，
覆盖已有同名值。关闭自动元数据保留选择，其他既有字段不随勾选清空。
新表单的 `built_in_metadata` 展示默认是 `[]`，已有服务器值优先；
文档草稿仍只提交 dirty 字段，省略表示保留，显式 `[]` 才表示清空。
文档级配置继续使用文档自己的 PATCH 与草稿生命周期。

Pipeline 选择复用文档级目录查询，按知识库 `tenant_id` 和 `dataflow_canvas` 筛选，
支持搜索、分页、失败重试及已选项回查。不可用的已有选择保留并提示，不自动替换。
两端创建管道知识库时都提交 `parse_type=2` 与 `pipeline_id`。Python 更新管道时直接提交 `pipeline_id`，切回内置时发送空值并提交 `chunk_method`。Go 管道更新提交 `parse_type=2` 与 `pipeline_id`，内置解析器用 `parse_type=1` 和 `parser_id`。Go 的描述和头像在创建后编辑。

语言、排名和检索权重是知识库顶层字段。摘要树的聚类方法与构建方式直接位于 `parser_config.raptor`，其他解析器选项保留各自的层级。表单和请求忽略已移除的 `ext` 包装，不从中读取配置。

Pipeline 模式的 `parser_config` 由两部分组成，后端把它们合并到已存的配置里：

- 属于知识库本身的设置：知识图谱、RAPTOR、全局索引模型和标签集。四项都没改时不带，
  已存的内置分块参数不变。标签集只用于单独改成内置方法的文档，Pipeline 解析的文档不打标签。
- 管线参数：只带本次改动的节点和字段，数组整体替换，显式的零值、关闭和空列表保留。

展开管线参数后，设置页只读取当前租户的流程图，并按依赖顺序显示解析、分块、提取和索引节点。
同一类型可以有多个节点，参数按原始节点 ID 区分。快捷输入和节点编辑框共享本页草稿。
取消关闭编辑框，确认时校验并更新草稿，最后由设置页统一保存。
要删除某类文件解析器或修改节点连线，请在流程设计器中操作。
只改名称/描述的快速编辑省略 Pipeline 字段，保留现有关联。

当前详情页没有数据集总 `size` 的展示消费者。关联连接器通过
`useDataSourceByKb` 的独立领域查询获取，不依赖详情 `connectors`；
分块设置保存不发送 `connectors`，避免覆盖关联。

## 编辑状态与保存范围

是否有未保存的更改由 `hasSettingsChanges` 判断：比较「现在保存会发出的请求」与上次保存的内容，
不使用 React Hook Form 的 `isDirty`：部分控件写值时不标记 dirty。保存与放弃按钮、
站内离开确认和关闭标签页提示都以它为准。

`useSettingsDraft` 在知识库重新读取后合并表单：用户改过的字段保留，其余字段更新为服务器的值。
保存成功后立即以提交的内容为基准，保存期间继续输入的内容仍算未保存。

文档在加入时复制一份分块配置，之后与知识库设置无关。分块方法或参数保存后，页面顶部说明
新设置只用于之后添加的文档，并链接到文档页；全局索引（GraphRAG、RAPTOR 及其模型）的修改
不显示该说明。这里不提供「全部重新解析」：现有解析接口沿用每份文档自己的旧参数。

单份文档可在文档列表打开切分方式，展开数据管道参数，再按算子修改。弹窗只提交本次修改的字段，
保存走 `PATCH /api/v1/datasets/{id}/documents/{document_id}`，再按文档 ID 独立读取列表确认。
选择另一条管道会丢弃上一条管道的算子草稿，即使两条管道的节点同名也不会复用。
数据管道与知识库默认设置保持不变。自定义管道从授权画布加载，模板列表不包含算子详情。
Go 从内置模板详情加载可执行的算子。Python 内置分块方法继续使用原生的配置项。

## 回归与运行验收

表单值回归覆盖嵌套/扁平读取、明确关闭、重叠比例校验及 metadata 保留。
页面回归使用真实 Query hook、API 字段映射、表单 resolver 和分块控件，
覆盖编辑、保存请求、重新挂载及失败后重试。新行为验收还须在隔离环境实际保存，
检查业务码、独立 GET 与数据库读回，再完整重载页面确认回显；合同测试不能替代该验收。

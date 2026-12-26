# Agent 探索页

[`/agent/:id/explore`](./index.tsx) 在一处展示当前 Agent 的对话、历史和运行详情。进入新会话时先显示本地输入框，用户第一次发送后才创建服务端会话。草稿调试和已发布版本共用页面，已有会话始终沿用服务端保存的执行来源。

## 选择会话与发送

[路由参数](./hooks/use-explore-url-params.ts) 使用 `sessionId`、`isNew` 和 `runMode`，读取时兼容旧参数 `session`。明确新建时忽略残留的会话 ID。首次创建成功后，把本轮请求和草稿迁移到返回的 ID，地址栏更新期间允许继续接收同一轮回答。

- [会话历史](./hooks/use-explore-sessions.ts) 按时间分组。搜索匹配服务端的消息正文。缺少有效标题时，从首条普通用户消息提取显示名称，保留服务端原始记录。删除需要确认，异步响应到达时以当前选择为准。
- [运行来源](./hooks/use-explore-run-source.ts) 决定入口参数和任务模式。历史、草稿配置或发布预览加载期间暂停发送。发布预览不可用时提示用户重试，保留已选版本。
- [草稿](./hooks/use-explore-drafts.ts) 在内存中按用户、租户、Agent 和会话隔离。发送需要先填 Begin 参数时保留草稿，接纳后只清除刚提交的内容。生成期间可以接着写，当前运行结束后再发送。
- [请求归属](./hooks/use-explore-request-owner.ts) 从创建会话前生效，覆盖等待首帧、读取、停止和刷新。切换会话、重新新建或卸载时立即撤销旧请求。即使从 A 切到 B 又回到 A，第一轮 A 的消息和取消结果也不能更新当前对话。

## 当前后端契约

[Agent API](../../../api/agent.ts) 负责会话操作和鉴权，[请求映射](../../../api/agent-execution.ts) 负责运行参数。服务端数据使用 `agentQueryKeys`，流式正文保留在当前会话的消息列表中。

| 操作 | 方法与路径                                              | 关键行为                                                                                           |
| ---- | ------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| 创建 | `POST /api/v1/agents/{canvasId}/sessions`               | 提交 `name` 和 `release`，使用返回的 `id`                                                          |
| 读取 | `GET /api/v1/agents/{canvasId}/sessions/{sessionId}`    | 读取历史及执行来源，恢复最后一条仍有效的输入表单                                                   |
| 运行 | `POST /api/v1/agents/chat/completions`                  | 传 `stream: true`、`agent_id`、`session_id`、`query`、`files`、`inputs`，可选 `a2ui` 和 `metadata` |
| 取消 | `POST /api/v1/tasks/{taskId}/cancel`                    | 仅使用本轮事件中的 `task_id`，成功响应表示请求已提交或无需执行                                     |
| 删除 | `DELETE /api/v1/agents/{canvasId}/sessions/{sessionId}` | 操作对象固定为确认时选择的会话                                                                     |

会话变量定义位于 `variables`，运行值位于 `globals['env.<key>']`。保留 `false`、`0` 和合法空值。执行来源和权限边界见 [Agent 运行协议](../runtime-contract.md)。

## 怎样判断一轮运行结束

[运行请求](./hooks/use-explore-run-request.ts) 调用 [consumeRuntimeRun](../features/runtime-workbench/runtime-stream.ts)，通过 [共享 SSE 解析器](../../../lib/streaming/transport.ts) 消费响应。页面在应用事件之前校验请求归属。带有其他会话 ID 的事件会被丢弃，缺少 ID 的事件沿用当前请求的归属。若整条流只有其他会话的事件，即使最后收到 `[DONE]` 也报告失败。

| 接收结果                                     | 界面反馈与下一步                                                                                                           |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `message`                                    | 追加本轮正文。即使带 `final` 也继续接收后续业务事件                                                                        |
| `message_end` 或 `workflow_finished`         | 记录完成证据，保留引用、输出和附件，继续读取可能跟随的表单或错误。随后直接关闭连接也可判定完成                             |
| `user_inputs` / `waiting_for_user`           | 等待用户输入。保留已完成的回答，将新表单单独显示。提交后在同一会话继续，后续 `[DONE]` 不会把等待状态改为完成               |
| `[DONE]`                                     | 兼容旧结束标记，缺少更明确的失败或等待输入事件时确认完成                                                                   |
| 业务错误、`error` 或工作流输出 `_ERROR`      | 立即停止本地读取，保留已有正文并显示固定的本地化错误提示，丢弃迟到的内容                                                   |
| 没有结束证据就到达 EOF，或已有内容后连接中断 | 标为已中断，保留已收到的内容，允许核对后再次发送。首次请求或开始读取前失败时给出错误提示                                   |
| 用户点击停止                                 | 立即停止接收并恢复输入。当前任务 ID 已知时另行请求服务端取消，结果在详情中显示。服务端是否停止、该轮是否写入历史需另行确认 |

本地读取和服务端取消分别处理。收到已确认的失败时只关闭当前读取器。用户主动停止则同步释放当前请求并关闭读取器，即使上游连接还未关闭，也允许用户发起下一轮。各轮独立清理中止监听器，结束时只刷新本会话。

## 共享组件合同

[运行事件归并](../features/runtime-workbench/runtime-events.ts) 负责正文、思考、附件、引用、执行记录和 A2UI 命令。会话页、编辑器、分享页和浮窗共用该逻辑。每个入口负责自身的运行归属、反馈和后续操作。

[消息存储](../features/runtime-workbench/runtime-transcript.ts) 在收到增量时立即更新，按帧绘制。发生停止、失败、等待输入或完成时立即显示最终可见内容。[消息列表](../components/runtime-chat/runtime-chat-message-list.tsx) 订阅行 ID，每条 [消息行](../components/runtime-chat/runtime-chat-row.tsx) 单独订阅自己的内容。滚动由宿主负责。

[等待输入](../features/runtime-workbench/wait-messages.ts) 根据 `message_end` 和已收到的非空正文拆分回答与后续表单。表单保存真实的 `message_id` 和明确的本地来源 ID，引用和下载仍属于回答。历史中的 `runtime_pause` 只在末条消息上恢复为可提交表单。等待表单提交时禁用[普通输入框](../components/runtime-chat/runtime-chat-composer.tsx)，恢复运行后清除对应表单。保留合法的零值和布尔值。

[提问表单](../components/runtime-chat/awaiting-input-form.tsx) 不替用户作答：服务端没有给值的数字留空，是/否不预选，必填项没有回答时不能提交。提交的每一项保持服务端下发的字段和顺序，只写入 `value`，没有回答的选填数字和是/否写 `null`。[回答摘要](../components/runtime-chat/submitted-answers.tsx) 只随本次页面的用户消息显示，不参与请求。节点调试使用另一套表单，不受此规则影响。

## 回归与门禁

| 需要验证的行为                   | 测试入口                                                                                                                                                                                                                       |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 首次发送、切换会话、恢复历史表单 | [会话选择](./__tests__/session-selection.test.tsx)、[页面交互](./__tests__/session-chat-page.test.tsx)                                                                                                                         |
| 停止、异会话和迟到事件           | [请求归属](./__tests__/stream-ownership.test.tsx)、[任务取消](./__tests__/cancellation.test.tsx)                                                                                                                               |
| 运行来源、草稿和开始参数         | [执行协议](./__tests__/execution-contract.test.tsx)、[草稿](./__tests__/composer-drafts.test.tsx)                                                                                                                              |
| 异常断线、读取器释放、消息拆分   | [运行流](../features/runtime-workbench/__tests__/runtime-stream.test.ts)、[等待输入](../features/runtime-workbench/__tests__/wait-messages.test.ts)、[消息行](../components/runtime-chat/__tests__/runtime-chat-rows.test.tsx) |

页面测试使用实际路由、查询、输入框和受控的 HTTP/SSE 响应。消息行与运行时另有独立测试。上述检查覆盖本地交互和请求行为，实际模型执行、服务端任务取消和持久化需在对应环境另行验证。

## 历史依据

早期会话选择适配覆盖上游 `4f6651968a4d3bd2d6635c048e1b5cf454b5221f`、`c7dec3b9123c32e3782068437385470effd08a93` 和 `575984877f83cf48277a4eff154d904e80238ddc`。2026-10-02 的本地跨端验收使用当时的后端 `9bf2c4d7a797c1ed14ad35db3b2a69e1c850dca6` 和隔离数据验证会话切换、变量默认值、HTTP/SSE 与清理结果。该记录只对应当时的版本和环境，服务端任务取消另见[运行台说明](../features/runtime-workbench/README.md)。

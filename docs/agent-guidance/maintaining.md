# 维护编码助手的指令

修改 `AGENTS.md`、`CLAUDE.md` 或本目录的专题文档前读这一页。

## 一条规则放在哪里

| 内容                                   | 位置                                                                     |
| -------------------------------------- | ------------------------------------------------------------------------ |
| 每次任务都用得上，而且从代码看不出来   | [AGENTS.md](../../AGENTS.md)                                             |
| 只在修改某类能力时需要                 | 本目录的专题文档，并在 AGENTS.md 的任务索引里写清触发条件                |
| 只和一个目录有关                       | 该目录的 `README.md` 或合同文档                                          |
| 不允许有例外，并且能由程序判断         | lint 规则、测试或 CI 检查。指令只能影响模型的选择，不能保证执行          |
| 个人习惯、本机路径                     | 不提交的 `CLAUDE.local.md` 或工具的用户级配置。前者需先加进 `.gitignore` |
| 目录结构、依赖版本、读代码就知道的事实 | 不写                                                                     |

`CLAUDE.md` 只保留 `@AGENTS.md` 一行。Claude Code 找到 `CLAUDE.md` 后，默认不再单独读取 `AGENTS.md`，所以这一行不能删。不要改成符号链接，Windows 上的 Git 默认会把它检出成普通文本文件。也不要用 `@` 导入专题文档，导入的内容在启动时全部加载，不节省上下文。

## 什么时候增加，什么时候删除

- 同一个错误纠正过两次，再写成规则。先考虑能否改用 lint 或测试。
- 写成可以核对的具体要求，难以理解时附一句原因。模型能据此处理没写到的情况。
- 用平常的语气。大写、“强制”和重复强调容易让模型过度执行。规则总被忽略时，先检查文件是否过长、是否互相矛盾，再考虑改成程序检查。
- 改名或删除脚本、目录、导出时，在 `AGENTS.md` 和 `docs/agent-guidance/` 里搜索旧名称。
- 换用新一代模型后重新审视。为旧模型的弱点写的提醒，可能已经成为负担。

`AGENTS.md` 控制在 200 行以内。Codex 默认最多读取 32 KiB 的项目指令，中文每字占 3 字节，超出的文件不再加入。

## 改完之后核对

1. 相对链接、锚点、`npm run` 命令和代码路径都存在。
2. 新增的命令在本机实际运行过。涉及环境变量的命令分别在 Windows 和 macOS 或 Linux 上考虑。
3. 同一条规则没有在两处写出不同的说法。
4. 在 Claude Code 里用 `/context all` 查看实际加载的指令文件，用 `/doctor prompt-audit` 查找过期或冲突的内容。

## 依据

核对日期为 2026-12-24。

- Claude Code 文档：[指令文件与记忆](https://code.claude.com/docs/en/memory)、[最佳实践](https://code.claude.com/docs/en/best-practices)、[大型代码库](https://code.claude.com/docs/en/large-codebases)
- Anthropic 工程文章：[The new rules of context engineering for Claude 5 generation models](https://claude.dev/blog/the-new-rules-of-context-engineering-for-claude-5-generation-models/)，建议精简指令，把篇幅留给代码库里的陷阱
- OpenAI：[Codex 的 AGENTS.md 说明](https://developers.openai.com/codex/guides/agents-md)、[Rethinking skills and prompts for GPT-6 Astra](https://developers.openai.com/blog/rethinking-skills-and-prompts-for-gpt-6-astra)
- 研究：[Evaluating AGENTS.md](https://arxiv.org/abs/2602.11988) 的摘要指出，仓库级指令文件总体上没有提高任务成功率，平均成本却增加两成以上。具体指令会被遵守，仓库概览没有帮助

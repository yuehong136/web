import enFlow from '@/locales/en-US/flow'
import zhFlow from '@/locales/zh-CN/flow'
import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createInstance } from 'i18next'
import { I18nextProvider } from 'react-i18next'
import type { MCPServer } from '@/types/mcp'
import { CodeExecAttachmentList } from '../components/code-exec-attachment-list'
import { Operator } from '../../../constant'
import { buildGraphNode } from '../../../operators'
import { getOperatorDefinition } from '../../../operators/registry'
import {
  CodeExecDebugStatus,
  canShowSingleStepDebug,
  groupCodeExecDebugOutput,
  isFormSheetTitleEditable,
  normalizeCodeExecActualTypeForContract,
  parseCodeExecAttachmentLink,
  parseCodeExecContractMismatch,
  resolveFormSheetDescription,
  resolveFormSheetIconKey,
  resolveLegacyRendererKey,
  resolveSelectedToolContext,
  shouldUseCodeExecDebugLayout,
} from '../utils'

test('normal operator metadata resolves from registry defaults', () => {
  const operatorDefinition = getOperatorDefinition(Operator.Agent)

  assert.equal(
    resolveFormSheetDescription({
      operatorType: Operator.Agent,
      operatorDefinition,
    }),
    operatorDefinition?.description,
  )
  assert.equal(
    resolveFormSheetIconKey({
      operatorType: Operator.Agent,
      operatorDefinition,
    }),
    operatorDefinition?.iconKey,
  )
  assert.equal(resolveLegacyRendererKey(Operator.Agent), Operator.Agent)
})

test('root nodes stay read-only while normal nodes remain editable', () => {
  assert.equal(
    isFormSheetTitleEditable(getOperatorDefinition(Operator.Begin)),
    false,
  )
  assert.equal(
    isFormSheetTitleEditable(getOperatorDefinition(Operator.File)),
    false,
  )
  assert.equal(
    isFormSheetTitleEditable(getOperatorDefinition(Operator.Tool)),
    true,
  )
})

test('debug availability is driven by registry metadata', () => {
  for (const type of [
    Operator.Agent,
    Operator.ExeSQL,
    Operator.YahooFinance,
    Operator.BGPT,
    Operator.Browser,
  ]) {
    assert.equal(
      canShowSingleStepDebug(getOperatorDefinition(type)),
      true,
      type,
    )
  }
  assert.equal(
    canShowSingleStepDebug(getOperatorDefinition(Operator.Begin)),
    false,
  )
})

test('CodeExec debug layout is selected only for Code nodes', () => {
  assert.equal(shouldUseCodeExecDebugLayout(Operator.Code), true)
  assert.equal(shouldUseCodeExecDebugLayout(Operator.Agent), false)
})

test('groupCodeExecDebugOutput separates business value and system outputs', () => {
  const grouped = groupCodeExecDebugOutput(
    {
      answer: { ok: true },
      actual_type: 'object',
      raw_result: { ok: true },
      content: 'printed log',
      _ERROR: '',
      _ARTIFACTS: ['chart.png'],
      attachments: ['chart.png'],
      _ATTACHMENT_CONTENT: [{ name: 'chart.png' }],
      ignored: 'value',
    },
    {
      name: 'answer',
      type: 'object',
    },
  )

  assert.equal(grouped.businessOutputName, 'answer')
  assert.deepEqual(grouped.businessOutputValue, { ok: true })
  assert.equal(grouped.hasBusinessOutput, true)
  assert.equal(grouped.expectedType, 'object')
  assert.equal(grouped.actualType, 'object')
  assert.deepEqual(grouped.rawResult, { ok: true })
  assert.equal(grouped.content, 'printed log')
  assert.equal(grouped.status, CodeExecDebugStatus.Succeeded)
  assert.deepEqual(grouped.attachments, ['chart.png'])
  assert.deepEqual(grouped.systemOutputs, {
    _ERROR: '',
    _ARTIFACTS: ['chart.png'],
    actual_type: 'object',
    raw_result: { ok: true },
    content: 'printed log',
    attachments: ['chart.png'],
    _ATTACHMENT_CONTENT: [{ name: 'chart.png' }],
  })
})

test('groupCodeExecDebugOutput falls back to raw_result when business key is absent', () => {
  const grouped = groupCodeExecDebugOutput(
    {
      actual_type: 'array',
      raw_result: [1, 2, 3],
      content: '',
    },
    {
      name: 'result',
      type: 'array',
    },
  )

  assert.equal(grouped.businessOutputName, 'result')
  assert.equal(grouped.businessOutputValue, undefined)
  assert.equal(grouped.hasBusinessOutput, true)
  assert.deepEqual(grouped.rawResult, [1, 2, 3])
  assert.equal(grouped.status, CodeExecDebugStatus.Succeeded)
})

test('CodeExec debug output treats _ERROR as a failed run', () => {
  const grouped = groupCodeExecDebugOutput(
    {
      result: null,
      _ERROR: 'Exception executing code',
      actual_type: '',
      raw_result: null,
      attachments: [],
    },
    {
      name: 'result',
      type: 'string',
    },
  )

  assert.equal(grouped.status, CodeExecDebugStatus.ExecutionError)
  assert.equal(grouped.errorMessage, 'Exception executing code')
  assert.equal(grouped.suggestedType, undefined)
})

test('CodeExec execution errors do not suggest output type changes', () => {
  const grouped = groupCodeExecDebugOutput(
    {
      result: null,
      _ERROR: 'Exception executing code',
      actual_type: 'Object',
      raw_result: { partial: true },
    },
    {
      name: 'result',
      type: 'string',
    },
  )

  assert.equal(grouped.status, CodeExecDebugStatus.ExecutionError)
  assert.equal(grouped.actualType, 'Object')
  assert.equal(grouped.suggestedType, undefined)
})

test('CodeExec contract mismatch extracts expected and actual types', () => {
  const message =
    'CodeExec contract mismatch at value: expected type String, got Object'
  const mismatch = parseCodeExecContractMismatch(message)
  const grouped = groupCodeExecDebugOutput(
    {
      result: null,
      _ERROR: message,
      actual_type: 'Object',
      raw_result: { result: 'success' },
    },
    {
      name: 'result',
      type: 'string',
    },
  )

  assert.deepEqual(mismatch, {
    expectedType: 'String',
    actualType: 'Object',
  })
  assert.equal(grouped.status, CodeExecDebugStatus.ContractError)
  assert.deepEqual(grouped.contractMismatch, mismatch)
  assert.equal(grouped.suggestedType, 'object')
  assert.equal(normalizeCodeExecActualTypeForContract('Object'), 'object')
})

test('CodeExec attachment strings are normalized into safe links', () => {
  assert.deepEqual(
    parseCodeExecAttachmentLink(
      '[Download result.csv](/v1/document/artifact/a)',
    ),
    {
      label: 'Download result.csv',
      href: '/v1/document/artifact/a',
    },
  )
  assert.deepEqual(parseCodeExecAttachmentLink('javascript:alert(1)'), {
    label: 'javascript:alert(1)',
  })
  assert.deepEqual(
    parseCodeExecAttachmentLink(
      '[Download chart.png](/api/v1/documents/artifact/chart.png?run_id=run-1)',
    ),
    {
      label: 'Download chart.png',
      href: '/api/v1/documents/artifact/chart.png?run_id=run-1',
    },
  )
  assert.deepEqual(
    parseCodeExecAttachmentLink('//outside.example/v1/document/artifact/a'),
    { label: '//outside.example/v1/document/artifact/a' },
  )
})

test('CodeExec artifact links use the API origin while external links remain ordinary', async () => {
  const i18n = createInstance()
  await i18n.init({ lng: 'en-US', resources: { 'en-US': { translation: {} } } })
  const html = renderToStaticMarkup(
    createElement(
      I18nextProvider,
      { i18n },
      createElement(CodeExecAttachmentList, {
        attachments: [
          '[Chart](/api/v1/documents/artifact/chart.png?run_id=run-1&session_id=session-1)',
          '[Legacy](/v1/document/artifact/old.csv?run_id=debug-run)',
          '[Outside](https://outside.example/v1/document/artifact/public.png)',
        ],
      }),
    ),
  )

  assert.match(
    html,
    /href="http:\/\/localhost:8000\/api\/v1\/documents\/artifact\/chart\.png\?run_id=run-1&amp;session_id=session-1"/,
  )
  assert.match(
    html,
    /href="http:\/\/localhost:8000\/v1\/document\/artifact\/old\.csv\?run_id=debug-run"/,
  )
  assert.match(
    html,
    /href="https:\/\/outside\.example\/v1\/document\/artifact\/public\.png"/,
  )
})

test('tool context resolves legacy tool metadata and MCP context separately', () => {
  const agentNode = buildGraphNode(Operator.Agent, {
    id: 'agent-1',
    form: {
      tools: [
        {
          id: 'wiki-tool',
          component_name: Operator.Wikipedia,
          name: 'Wiki Search',
          description: 'Search Wikipedia entries.',
          params: { top_n: 5 },
        },
      ],
      mcp: [
        {
          mcp_id: 'mcp-1',
          tools: {
            search_docs: {
              description: 'Search docs',
            },
          },
        },
      ],
    },
  })
  const toolNode = buildGraphNode(Operator.Tool, {
    id: 'tool-node-1',
  })
  const operatorDefinition = getOperatorDefinition(Operator.Tool)
  const toolContext = resolveSelectedToolContext({
    operatorType: Operator.Tool,
    clickedToolId: 'wiki-tool',
    currentNodeId: 'tool-node-1',
    nodes: [agentNode, toolNode],
    edges: [
      {
        id: 'agent-tool-edge',
        source: agentNode.id,
        target: toolNode.id,
      },
    ],
    mcpServers: [],
  })
  const mcpServer: MCPServer = {
    id: 'mcp-1',
    name: 'Docs MCP',
    url: 'https://example.com/mcp',
    server_type: 'http',
    description: 'Reusable MCP toolchain.',
  }
  const mcpContext = resolveSelectedToolContext({
    operatorType: Operator.Tool,
    clickedToolId: 'mcp-1',
    currentNodeId: 'tool-node-1',
    nodes: [agentNode, toolNode],
    edges: [
      {
        id: 'agent-tool-edge',
        source: agentNode.id,
        target: toolNode.id,
      },
    ],
    mcpServers: [mcpServer],
  })

  assert.equal(toolContext?.operator, Operator.Wikipedia)
  assert.equal(toolContext?.agentNodeId, agentNode.id)
  assert.equal(toolContext?.toolIndex, 0)
  assert.equal(
    resolveFormSheetDescription({
      operatorType: Operator.Tool,
      operatorDefinition,
      toolContext,
    }),
    'Search Wikipedia entries.',
  )
  assert.equal(
    resolveFormSheetIconKey({
      operatorType: Operator.Tool,
      operatorDefinition,
      toolContext,
    }),
    Operator.Wikipedia,
  )
  assert.equal(resolveLegacyRendererKey(Operator.Tool), Operator.Tool)

  assert.equal(mcpContext?.mcpServer?.id, 'mcp-1')
  assert.equal(mcpContext?.agentNodeId, agentNode.id)
  assert.equal(mcpContext?.mcpIndex, 0)
  assert.equal(
    resolveFormSheetDescription({
      operatorType: Operator.Tool,
      operatorDefinition,
      toolContext: mcpContext,
    }),
    'Reusable MCP toolchain.',
  )
  assert.equal(
    resolveFormSheetIconKey({
      operatorType: Operator.Tool,
      operatorDefinition,
      toolContext: mcpContext,
    }),
    Operator.Tool,
  )
  assert.equal(resolveLegacyRendererKey(Operator.Tool), Operator.Tool)
})

test('unknown operators fall back safely when no renderer or registry metadata exists', () => {
  assert.equal(resolveLegacyRendererKey(undefined), undefined)
  assert.equal(
    resolveFormSheetDescription({
      operatorType: 'UnknownOperator' as Operator,
    }),
    'UnknownOperator node is still using legacy form content.',
  )
  assert.equal(
    resolveFormSheetIconKey({
      operatorType: 'UnknownOperator' as Operator,
    }),
    'UnknownOperator',
  )
})

test('Browser description metadata follows the active locale without changing protocol IDs', async () => {
  const i18n = createInstance()
  await i18n.init({
    lng: 'en-US',
    resources: {
      'en-US': { translation: enFlow },
      'zh-CN': { translation: zhFlow },
    },
  })
  const options = {
    operatorType: Operator.Browser,
    operatorDefinition: getOperatorDefinition(Operator.Browser),
    t: i18n.t.bind(i18n),
  }
  const english = resolveFormSheetDescription(options)
  assert.match(english, /OpenAI uses the Responses API/)
  assert.match(english, /OpenAI-compatible Chat Completions/)
  await i18n.changeLanguage('zh-CN')
  const chinese = resolveFormSheetDescription(options)
  assert.match(chinese, /OpenAI 使用 Responses API/)
  assert.match(chinese, /兼容 OpenAI Chat Completions/)
  assert.equal(resolveLegacyRendererKey(Operator.Browser), 'Browser')
})

test('Keenable uses the active language in both node and tool forms', async () => {
  const i18n = createInstance()
  await i18n.init({
    lng: 'en-US',
    resources: {
      'en-US': { translation: enFlow },
      'zh-CN': { translation: zhFlow },
    },
  })
  const t = i18n.t.bind(i18n)
  const node = {
    operatorType: Operator.KeenableSearch,
    operatorDefinition: getOperatorDefinition(Operator.KeenableSearch),
    t,
  }
  const tool = {
    operatorType: Operator.Tool,
    toolContext: { id: 'search', operator: Operator.KeenableSearch },
    t,
  }
  for (const [lang, message] of [
    ['en-US', /Search the web/],
    ['zh-CN', /搜索网页/],
  ] as const) {
    await i18n.changeLanguage(lang)
    assert.match(resolveFormSheetDescription(node), message)
    assert.match(resolveFormSheetDescription(tool), message)
  }
})

test('search tools and pipeline steps use localized descriptions inside the form sheet', async () => {
  const i18n = createInstance()
  await i18n.init({
    lng: 'en-US',
    resources: {
      'en-US': { translation: enFlow },
      'zh-CN': { translation: zhFlow },
    },
  })
  for (const language of ['en-US', 'zh-CN']) {
    await i18n.changeLanguage(language)
    for (const type of [
      Operator.ArXiv,
      Operator.GitHub,
      Operator.SearXNG,
      Operator.QAChunker,
      Operator.Parser,
    ]) {
      const message = resolveFormSheetDescription({
        operatorType: type,
        operatorDefinition: getOperatorDefinition(type),
        t: i18n.t.bind(i18n),
      })
      assert.equal(/[一-鿿]/.test(message), language === 'zh-CN', type)
    }
  }
})

test('a tool edit must resolve to exactly one slot on the connected agent', () => {
  const makeAgent = (id: string, ids: string[]) =>
    buildGraphNode(Operator.Agent, {
      id,
      form: {
        tools: ids.map((key) => ({
          id: key,
          component_name: Operator.Retrieval,
          name: 'Search',
          params: { query: '{begin@topic}', dataset_ids: [id + key] },
        })),
      },
    })
  const a = makeAgent('Agent:A', ['first', 'middle', 'last'])
  const b = makeAgent('Agent:B', ['last'])
  const box = buildGraphNode(Operator.Tool, { id: 'Tool:box' })
  const choose = (clickedToolId: string, sources: string[], owner = a) =>
    resolveSelectedToolContext({
      operatorType: Operator.Tool,
      currentNodeId: box.id,
      clickedToolId,
      nodes: [b, owner, box],
      edges: sources.map((source) => ({ id: source, source, target: box.id })),
    })
  const last = choose('last', [a.id])
  assert.equal(last?.agentNodeId, a.id)
  assert.equal(last?.toolIndex, 2)
  assert.deepEqual(last?.tool?.params, {
    query: '{begin@topic}',
    dataset_ids: ['Agent:Alast'],
  })
  const edited = makeAgent(a.id, ['first', 'last'])
  assert.equal(choose('last', [a.id], edited)?.toolIndex, 1)
  assert.equal(choose('middle', [a.id], edited), undefined)
  assert.equal(choose('last', []), undefined)
  assert.equal(choose('last', ['Agent:unknown']), undefined)
  assert.equal(choose('last', [b.id, a.id]), undefined)
  assert.equal(
    choose('last', [a.id], makeAgent(a.id, ['last', 'last'])),
    undefined,
  )
  assert.equal(choose('Retrieval', [a.id], makeAgent(a.id, [''])), undefined)
})

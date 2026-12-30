import { describe, expect, it } from 'vitest'
import type { AgentDsl, AgentGraphNode } from '@/types/agent'
import { deserializeDslToGraph } from '../../operators'
import { checkGraph } from '../graph-checks'
import officialTemplates from './official-templates.json'

type Form = Record<string, unknown>

function node(id: string, form: Form = {}, parentId?: string) {
  const label = id === 'begin' ? 'Begin' : id.split(':')[0]
  return {
    id,
    parentId,
    position: { x: 0, y: 0 },
    data: { label, name: id.split(':')[1] ?? 'Start', form },
  } as AgentGraphNode
}

const link = (source: string, target: string, sourceHandle = 'start') => ({
  id: `${source}-${target}`,
  source,
  target,
  sourceHandle,
})

const issues = (
  nodes: AgentGraphNode[],
  edges: ReturnType<typeof link>[],
  rest: Partial<AgentDsl> = {},
) => checkGraph({ globals: {}, ...rest, graph: { nodes, edges } })

const model = { llm_id: 'chat@provider' }
const reply = (content = 'ok') => node('Message:Reply', { content: [content] })

describe('official templates', () => {
  // agent/templates of the server, less what no check reads: the texts keep
  // the parts in braces, positions, numbers and notes are left out.
  const templates = Object.entries(
    officialTemplates as unknown as Record<string, AgentDsl>,
  )

  it('covers all of them', () => expect(templates).toHaveLength(33))

  // The server fills in the default model when it hands a template out, and
  // nobody but the reader can choose the knowledge base.
  it.each(templates)('%s only asks for a model or a dataset', (_, dsl) => {
    const edges = dsl.graph!.edges.map((edge, index) => ({
      ...edge,
      id: `edge-${index}`,
    }))
    const { graph } = deserializeDslToGraph({
      ...dsl,
      graph: { nodes: dsl.graph!.nodes, edges },
    })
    expect(
      checkGraph({ ...dsl, graph }).filter(
        ({ kind }) => kind !== 'noModel' && kind !== 'noDataset',
      ),
    ).toEqual([])
  })
})

it('has nothing to say about a complete agent', () => {
  expect(
    issues(
      [
        node('begin', { inputs: { topic: { type: 'line' } } }),
        node('Agent:Write', {
          ...model,
          prompts: [{ content: '{begin@topic} {sys.query} {env.tone}' }],
        }),
        reply('{Agent:Write@content}'),
      ],
      [link('begin', 'Agent:Write'), link('Agent:Write', 'Message:Reply')],
      { variables: { tone: { name: 'tone', type: 'string', value: '' } } },
    ),
  ).toEqual([])
})

describe('unreachable nodes', () => {
  it('names the first node of each part that is cut off', () => {
    const found = issues(
      [
        node('begin'),
        reply(),
        node('CodeExec:Lost'),
        node('CodeExec:Next'),
        node('CodeExec:Round'),
        node('CodeExec:Trip'),
      ],
      [
        link('begin', 'Message:Reply'),
        link('CodeExec:Lost', 'CodeExec:Next'),
        link('CodeExec:Round', 'CodeExec:Trip'),
        link('CodeExec:Trip', 'CodeExec:Round'),
      ],
    )
    expect(found).toMatchObject([
      { kind: 'unreachable', nodeId: 'CodeExec:Lost', name: 'Lost' },
      { kind: 'unreachable', nodeId: 'CodeExec:Round', name: 'Round' },
    ])
  })

  it('knows how containers, tools and sub-agents hang together', () => {
    expect(
      issues(
        [
          node('begin'),
          node('Iteration:Each', { outputs: {} }),
          node('IterationItem:First', {}, 'Iteration:Each'),
          node('Agent:Inside', model, 'Iteration:Each'),
          node('Agent:Helper', model),
          node('Tool:Box'),
          node('Note:Hint'),
          reply(),
        ],
        [
          link('begin', 'Iteration:Each'),
          link('IterationItem:First', 'Agent:Inside'),
          link('Agent:Inside', 'Agent:Helper', 'agentBottom'),
          link('Agent:Inside', 'Tool:Box', 'tool'),
          link('Iteration:Each', 'Message:Reply'),
        ],
      ),
    ).toEqual([])
  })
})

it('expects an answer from a conversation only', () => {
  const alone = (form: Form) => issues([node('begin', form)], [])
  expect(alone({ mode: 'conversational' })).toMatchObject([
    { kind: 'noReply', nodeId: 'begin', name: 'Start' },
  ])
  expect(alone({ mode: 'task' })).toEqual([])
  expect(alone({ mode: 'Webhook' })).toEqual([])
  expect(issues([node('File')], [])).toEqual([])
})

it('asks for a model and a knowledge base only where a run needs them', () => {
  const nodes = [
    node('begin'),
    node('Agent:Bare', {
      tools: [{ id: 'search', component_name: 'Retrieval', params: {} }],
    }),
    node('Tool:Box'),
    node('Extractor:Default', { llm_id: '' }),
    node('Retrieval:Empty', { retrieval_from: 'dataset', dataset_ids: [] }),
    node('Retrieval:Memory', { retrieval_from: 'memory' }),
    node('Retrieval:Bound', { dataset_ids: ['kb'] }),
    node('Retrieval:Cleared', { dataset_ids: [], kb_ids: ['old'] }),
    reply(),
  ]
  const steps = nodes.filter(({ id }) => id !== 'Tool:Box')
  const found = issues(nodes, [
    ...steps.slice(1).map((step, index) => link(steps[index].id, step.id)),
    link('Agent:Bare', 'Tool:Box', 'tool'),
  ])
  expect(found).toMatchObject([
    { kind: 'noModel', nodeId: 'Agent:Bare', name: 'Bare' },
    {
      kind: 'noDataset',
      nodeId: 'Tool:Box',
      name: 'Bare',
      toolId: 'search',
    },
    { kind: 'noDataset', nodeId: 'Retrieval:Empty', name: 'Empty' },
    { kind: 'noDataset', nodeId: 'Retrieval:Cleared', name: 'Cleared' },
  ])
})

describe('references', () => {
  const chain = (source: AgentGraphNode, content: string, rest = {}) =>
    issues(
      [node('begin'), source, reply(content)],
      [link('begin', source.id), link(source.id, 'Message:Reply')],
      rest,
    )

  it('reports a node that was deleted, once per reader', () => {
    expect(
      chain(node('CodeExec:Here'), '{Agent:Gone@content} {{Agent:Gone@x.y}}'),
    ).toMatchObject([
      {
        kind: 'deletedNode',
        nodeId: 'Message:Reply',
        name: 'Reply',
        missing: ['Agent:Gone'],
      },
    ])
  })

  it('reports a variable its node no longer has', () => {
    const code = node('CodeExec:Sum', {
      outputs: { total: { type: 'number' } },
    })
    expect(chain(code, '{CodeExec:Sum@total} {CodeExec:Sum@_ERROR}')).toEqual(
      [],
    )
    expect(chain(code, '{CodeExec:Sum@old}')).toMatchObject([
      expect.objectContaining({
        kind: 'deletedVariable',
        nodeId: 'Message:Reply',
        missing: ['Sum.old'],
      }),
    ])
  })

  it('checks the fields an agent was asked to return', () => {
    const agent = node('Agent:Ask', {
      ...model,
      outputs: {
        content: { type: 'string' },
        structured: { type: 'object', properties: { city: {} } },
      },
    })
    expect(chain(agent, '{Agent:Ask@structured.city}')).toEqual([])
    expect(chain(agent, '{Agent:Ask@structured.town}')).toHaveLength(1)
  })

  it('leaves alone what this client cannot know', () => {
    expect(chain(node('TavilySearch:Web'), '{TavilySearch:Web@new}')).toEqual(
      [],
    )
    // Neither a reference nor a deleted node.
    expect(
      chain(node('CodeExec:Here'), 'write to {name@example.com} or {item}'),
    ).toEqual([])
    // The canvas came without its list of variables.
    expect(
      checkGraph({
        globals: undefined as unknown as AgentDsl['globals'],
        graph: {
          nodes: [node('begin'), reply('{env.tone}')],
          edges: [link('begin', 'Message:Reply')],
        },
      }),
    ).toEqual([])
    expect(chain(node('CodeExec:Here'), '{env.tone}')).toMatchObject([
      expect.objectContaining({ missing: ['env.tone'] }),
    ])
  })

  it('ignores settings that are kept but switched off', () => {
    const gone = '{Agent:Gone@content}'
    expect(
      chain(node('UserFillUp:Ask', { enable_tips: false, tips: gone }), 'ok'),
    ).toEqual([])
    expect(
      chain(
        node('StringTransform:Cut', { method: 'split', script: [gone] }),
        'ok',
      ),
    ).toEqual([])
    expect(
      chain(node('CodeExec:Here', { script: `x = "${gone}"` }), 'ok'),
    ).toEqual([])
  })
})

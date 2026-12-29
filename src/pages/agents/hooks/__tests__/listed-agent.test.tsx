// @vitest-environment jsdom
import { act, useEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { agentAPI } from '@/api/agent'
import { adaptAgentFlow } from '@/pages/agent/adapters'
import type { AgentFlow } from '@/types/agent'
import { useExportAgent } from '../use-export-agent'
import { useRenameAgent } from '../use-rename-agent'

const download = vi.hoisted(() => vi.fn())
vi.mock('@/lib/agent', async (original) => ({
  ...(await original<typeof import('@/lib/agent')>()),
  downloadFlowJson: download,
}))

/** The list sends an agent without its canvas; reading it adds an empty one. */
const listed = adaptAgentFlow({ id: 'a', title: 'Research' })
const dsl = {
  graph: {
    nodes: [{ id: 'begin', type: 'beginNode', data: { label: 'Begin' } }],
    edges: [],
  },
}
let root: Root
let actions: {
  rename: (flow: AgentFlow, title: string) => Promise<void>
  save: (flow: AgentFlow) => void
}

function Probe() {
  const { rename } = useRenameAgent()
  const save = useExportAgent()
  useEffect(() => {
    actions = { rename, save }
  })
  return null
}

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  root = createRoot(document.createElement('div'))
  await act(async () =>
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <Probe />
      </QueryClientProvider>,
    ),
  )
})
afterEach(async () => {
  await act(async () => root.unmount())
  vi.restoreAllMocks()
})

it('renames an agent without sending a canvas that would replace its own', async () => {
  const save = vi.spyOn(agentAPI, 'setAgent').mockResolvedValue(listed)
  await act(async () => actions.rename(listed, '  Desk research '))
  expect(save).toHaveBeenCalledOnce()
  expect(save.mock.calls[0][0]).toEqual({ id: 'a', title: 'Desk research' })
})

it('reads the canvas of a listed agent before saving it to a file', async () => {
  vi.spyOn(agentAPI, 'fetchAgent').mockResolvedValue({
    ...listed,
    dsl,
  } as unknown as AgentFlow)
  await act(async () => {
    actions.save(listed)
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
  expect(download).toHaveBeenCalledOnce()
  expect(download.mock.calls[0][0]).toMatchObject({
    id: 'a',
    dsl: { graph: { nodes: [{ id: 'begin' }] } },
  })
})

const file = vi.hoisted(() => vi.fn())
vi.mock('@/lib/download', async (original) => ({
  ...(await original<typeof import('@/lib/download')>()),
  downloadJsonFile: file,
}))

it('downloads the search options without exposing credentials from the fetched canvas', async () => {
  const { downloadFlowJson } =
    await vi.importActual<typeof import('@/lib/agent')>('@/lib/agent')
  download.mockImplementationOnce(downloadFlowJson)
  const form = {
    api_key: 'list-private-key',
    site_include: ['docs.example.org'],
  }
  const canvas = {
    ...listed,
    dsl: {
      ...dsl,
      graph: {
        ...dsl.graph,
        nodes: [
          ...dsl.graph.nodes,
          { id: 'research', data: { label: 'Agent' } },
          { id: 'QueritSearch:q', data: { label: 'QueritSearch', form } },
        ],
      },
      components: {
        research: {
          obj: {
            component_name: 'Agent',
            params: {
              tools: [
                {
                  component_name: 'querit_search',
                  params: { api_key: 'tool-private-key', count: 7 },
                },
              ],
            },
          },
        },
      },
    },
  }
  vi.spyOn(agentAPI, 'fetchAgent').mockResolvedValue(
    canvas as unknown as AgentFlow,
  )
  await act(async () => {
    actions.save(listed)
    await vi.waitFor(() => expect(file).toHaveBeenCalledOnce())
  })
  const [content, filename] = file.mock.calls[0]
  expect(content).not.toHaveProperty('dsl')
  expect(content.globals).toEqual({})
  expect(content.graph.nodes.map((node: { id: string }) => node.id)).toEqual(
    Object.keys(content.components),
  )
  expect(JSON.stringify(content)).not.toContain('private-key')
  expect(JSON.stringify(content)).toContain('docs.example.org')
  expect(JSON.stringify(content)).toContain('"count":7')
  expect(filename).toMatch(/\.json$/)
  expect(JSON.stringify(canvas)).toContain('tool-private-key')
  expect(form.api_key).toBe('list-private-key')
})

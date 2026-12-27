import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, type ComponentProps, type PropsWithChildren } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { compilationAPI } from '@/api/knowledge-compilation'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { ModelOwner } from '@/hooks/model-owner'
import { compilationKeys } from '@/hooks/use-knowledge-compilation'
import { setProductLanguage } from '@/locales/i18n'
import { Operator } from '../../../constant'
import { ExtractorNode } from '../extractor-node'

vi.mock('..', () => ({
  RagNode: ({ children }: PropsWithChildren) => <article>{children}</article>,
}))
vi.mock('@/hooks/use-llm-request', () => ({
  useFetchMyLLMs: () => ({ myLLMs: {} }),
}))

const { render, cleanup } = createReactHarness()
const groups = {
  groups: [
    {
      id: 'a',
      name: 'Architecture',
      scope: 'file' as const,
      templates: [{ id: 't', kind: 'tree', config: {} }],
    },
    {
      id: 'b',
      name: 'Private wiki',
      scope: 'dataset' as const,
      templates: [{ id: 's', kind: 'artifacts', config: {} }],
    },
  ],
  total: 2,
}
let client: QueryClient
beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
  client = new QueryClient()
  vi.spyOn(compilationAPI, 'groups').mockResolvedValue(groups)
})
afterEach(async () => {
  await cleanup()
  client.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function canvas(label: string, ids: unknown, owner?: string) {
  const props: ComponentProps<typeof ExtractorNode> = {
    id: 'node',
    data: {
      label,
      name: label,
      form: { llm_id: 'model', compilation_template_group_ids: ids },
    },
    isConnectable: true,
    selected: false,
    dragging: false,
    draggable: true,
    selectable: true,
    deletable: true,
    type: 'contextNode',
    zIndex: 0,
    positionAbsoluteX: 0,
    positionAbsoluteY: 0,
  }
  return render(
    <QueryClientProvider client={client}>
      <ModelOwner.Provider value={owner}>
        <ExtractorNode {...props} />
      </ModelOwner.Provider>
    </QueryClientProvider>,
  )
}

const labels = () =>
  [...document.querySelectorAll('li')].map((item) => item.textContent)

it('shows the model and saved groups in DSL order, using IDs for unavailable groups', async () => {
  const ids = Object.freeze(['removed', 'a', 'b'])
  await canvas(Operator.Compiler, ids)
  await vi.waitFor(async () => {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(labels()).toEqual(['removed', 'Architecture', 'b'])
  })
  expect(document.body.textContent).toContain('model')
  expect(compilationAPI.groups).toHaveBeenCalledOnce()
  expect(client.getQueryData(compilationKeys.groups())).toEqual(groups)
  await canvas(Operator.Compiler, ['a'])
  expect(labels()).toEqual(['Architecture'])
})

it('does not fetch or borrow reader-owned names for shared pipelines', async () => {
  client.setQueryData(compilationKeys.groups(), groups)
  await canvas(Operator.Compiler, ['a'], 'pipeline-owner')
  expect(labels()).toEqual(['a'])
  expect(compilationAPI.groups).not.toHaveBeenCalled()
})

it('keeps Extractor and empty or malformed Compiler nodes independent of the template catalogue', async () => {
  await canvas(Operator.Extractor, ['a'])
  expect(labels()).toEqual([])
  for (const value of [null, [], [null, '', 1]]) {
    await canvas(Operator.Compiler, value)
    expect(labels()).toEqual([])
  }
  expect(compilationAPI.groups).not.toHaveBeenCalled()
})

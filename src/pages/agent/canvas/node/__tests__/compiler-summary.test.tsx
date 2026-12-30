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
      templates: [{ id: 't', name: 'Building map', kind: 'tree', config: {} }],
    },
    {
      id: 'b',
      name: 'Private wiki',
      scope: 'dataset' as const,
      templates: [{ id: 's', kind: 'wiki', config: {} }],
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
  vi.spyOn(compilationAPI, 'templates').mockResolvedValue([
    { id: 'tree', kind: 'tree', name: 'Summary tree', config: {} },
  ])
})
afterEach(async () => {
  await cleanup()
  client.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function canvas(
  label: string,
  source: Record<string, unknown>,
  owner?: string,
) {
  const props: ComponentProps<typeof ExtractorNode> = {
    id: 'node',
    data: {
      label,
      name: label,
      form: { llm_id: 'model', ...source },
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

it('shows each kind of selection without leaking missing IDs', async () => {
  await canvas(Operator.Compiler, { compilation_template_group_id: 'a' })
  await vi.waitFor(async () => {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(document.body.textContent).toContain('Architecture')
  })
  expect(document.body.textContent).toContain('model')
  expect(compilationAPI.groups).toHaveBeenCalledOnce()
  expect(client.getQueryData(compilationKeys.groups())).toEqual(groups)
  await canvas(Operator.Compiler, { compilation_template_id: 't' })
  expect(document.body.textContent).toContain('Building map')
  expect(document.body.textContent).toContain('Architecture')
  await canvas(Operator.Compiler, { builtin_compiler_id: 'tree' })
  expect(document.body.textContent).toContain('Summary tree')
  await canvas(Operator.Compiler, {
    compilation_template_id: 'missing-private',
  })
  expect(document.body.textContent).toContain('unavailable')
  expect(document.body.textContent).not.toContain('missing-private')
})
it('does not fetch or borrow reader-owned names for shared pipelines', async () => {
  client.setQueryData(compilationKeys.groups(), groups)
  await canvas(
    Operator.Compiler,
    { compilation_template_group_id: 'a' },
    'pipeline-owner',
  )
  expect(document.body.textContent).toContain('Only the pipeline owner')
  expect(document.body.textContent).not.toContain('Architecture')
  expect(compilationAPI.groups).not.toHaveBeenCalled()
  expect(compilationAPI.templates).not.toHaveBeenCalled()
})
it('does not resolve retired lists or empty drafts', async () => {
  await canvas(Operator.Extractor, { compilation_template_group_id: 'a' })
  await canvas(Operator.Compiler, {})
  for (const source of [
    { compilation_template_group_ids: ['a', 'b'] },
    { compilation_template_group_id: ['a'] },
  ]) {
    await canvas(Operator.Compiler, source)
    expect(document.body.textContent).toContain('needs review')
  }
  expect(compilationAPI.groups).not.toHaveBeenCalled()
  expect(compilationAPI.templates).not.toHaveBeenCalled()
})

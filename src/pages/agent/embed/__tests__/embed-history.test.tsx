import { act } from 'react'
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { agentQueryKeys } from '@/hooks/use-agent-query'
import { createQueryClient } from '@/lib/query-client'
import i18n, { setProductLanguage } from '@/locales/i18n'
import type { AgentEditorHeaderProps } from '../../components/agent-editor-header'
import type { VersionDialogProps } from '../../version-dialog'
import { EmbedAuthorised } from '../embed-authorised'

const shown = vi.hoisted(() => ({
  menu: undefined as AgentEditorHeaderProps['menu'] | undefined,
  dialog: undefined as VersionDialogProps | undefined,
}))
vi.mock('../../canvas', () => ({ default: () => null }))
vi.mock('../../components/agent-editor-header', () => ({
  AgentEditorHeader: ({ menu }: AgentEditorHeaderProps) => {
    shown.menu = menu
    return null
  },
}))
vi.mock('../../version-dialog/entry', () => ({
  VersionEntry: (props: VersionDialogProps) => {
    shown.dialog = props
    return null
  },
}))
vi.mock('@/api/system', () => ({
  systemAPI: { getTokenList: vi.fn(async () => []) },
}))

const view = createReactHarness()
const postToParent = vi.fn()
let client: QueryClient

async function render(category: string, show: string[]) {
  client.setQueryData(agentQueryKeys.detail('a1'), {
    id: 'a1',
    title: 'Support',
    canvas_category: category,
    dsl: { graph: { nodes: [], edges: [] }, components: {} },
  })
  await view.render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/agent/a1/embed']}>
        <Routes>
          <Route
            path="/agent/:id/embed"
            element={
              <EmbedAuthorised
                access={
                  {
                    show: new Set(show),
                    hideRail: false,
                    parentOrigin: 'https://host.example',
                  } as never
                }
                containerRef={() => {}}
                postToParent={postToParent}
                triggerSaveRef={{ current: () => {} }}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
  client = createQueryClient()
  client.setDefaultOptions({ queries: { staleTime: Infinity, retry: false } })
  shown.menu = undefined
  shown.dialog = undefined
})
afterEach(async () => {
  await view.cleanup()
  client.clear()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

it.each(['agent_canvas', 'dataflow_canvas'])(
  'tells the host page about a restored %s as about a save',
  async (category) => {
    await render(category, ['save', 'publish'])
    await act(async () => shown.menu!.onOpenHistory!())
    expect(shown.dialog).toMatchObject({
      initialTab: 'history',
      embedded: true,
      pipeline: category === 'dataflow_canvas',
    })
    shown.dialog!.onRestored!(true)
    shown.dialog!.onRestored!(false)
    expect(postToParent.mock.calls.map(([message]) => message)).toEqual([
      { type: 'save-success', agentId: 'a1', title: 'Support' },
      { type: 'save-error', error: i18n.t('common.saveFailed') },
    ])
  },
)

it('keeps the history from a host that did not ask for it', async () => {
  await render('dataflow_canvas', ['save'])
  expect(shown.menu!.onOpenHistory).toBeUndefined()
})

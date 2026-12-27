import { act } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { agentAPI } from '@/api/agent'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import { createQueryClient } from '@/lib/query-client'
import type { AgentFlow } from '@/types/agent'
import { resetDraft, savedGraph, useAgentDraft } from '../../draft'
import { useEditorPanels } from '../use-editor-panels'

const { getTokenList } = vi.hoisted(() => ({ getTokenList: vi.fn() }))
vi.mock('@/api/system', () => ({ systemAPI: { getTokenList } }))
vi.mock('../../share/entry', () => ({
  ShareEntry: ({
    betaToken,
    onOpenPublish,
  }: {
    betaToken: string
    onOpenPublish: () => void
  }) => (
    <>
      <output>{betaToken || 'no token'}</output>
      <button type="button" data-publish onClick={onOpenPublish} />
    </>
  ),
}))
vi.mock('../../version-dialog/entry', () => ({
  VersionEntry: ({
    hideModal,
    publishedToken,
    onOpenShare,
  }: {
    hideModal: () => void
    publishedToken?: string
    onOpenShare?: () => void
  }) => (
    <button type="button" data-close onClick={hideModal}>
      {publishedToken || onOpenShare ? 'a link' : 'no link'}
    </button>
  ),
}))

const view = createReactHarness()

function Editor({ embedded }: { embedded?: boolean }) {
  const { panels, openShare, openPublish, openSettings } = useEditorPanels({
    id: 'agent-1',
    flow: { id: 'agent-1', title: 'Desk', dsl: {} } as unknown as AgentFlow,
    mode: 'agent',
    title: 'Desk',
    saving: false,
    embedded,
    buildDslData: vi.fn(),
    onOpenExplore: vi.fn(),
  })
  return (
    <>
      <button type="button" onClick={openShare} />
      <button type="button" data-open-publish onClick={openPublish} />
      <button type="button" data-open-settings onClick={openSettings} />
      {panels}
    </>
  )
}

const render = (embedded?: boolean) =>
  view.render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter>
        <Editor embedded={embedded} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
const press = (selector: string) =>
  act(async () => {
    const button = document.querySelector<HTMLElement>(selector)!
    button.focus()
    button.click()
  })

beforeEach(() => vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true))
afterEach(async () => {
  await view.cleanup()
  vi.unstubAllGlobals()
})

it('shares with the token there is now, not the one from when the editor opened', async () => {
  getTokenList.mockResolvedValue([{ beta: 'removed-since' }])
  await render()
  await vi.waitFor(() => expect(getTokenList).toHaveBeenCalled())

  getTokenList.mockResolvedValue([])
  await press('button')
  await vi.waitFor(() =>
    expect(document.querySelector('output')!.textContent).toBe('no token'),
  )
})

it('goes back to where the first panel was opened when one led to another', async () => {
  getTokenList.mockResolvedValue([{ beta: 'public' }])
  await render()
  const opener = document.querySelector('button')
  await press('button')
  await press('[data-publish]')
  await press('[data-close]')
  await vi.waitFor(() => expect(document.activeElement).toBe(opener))
})

it('neither reads the token nor hands on a link inside another site', async () => {
  getTokenList.mockReset()
  await render(true)
  await press('[data-open-publish]')
  expect(document.querySelector('[data-close]')!.textContent).toBe('no link')
  expect(getTokenList).not.toHaveBeenCalled()
})

it('leaves the name typed for another agent alone when these settings are saved', async () => {
  getTokenList.mockResolvedValue([])
  const nativeDialog = stubNativeDialog()
  let answer!: (value: unknown) => void
  const update = vi
    .spyOn(agentAPI, 'updateSetting')
    .mockReturnValue(new Promise((resolve) => (answer = resolve)) as never)
  const saveButton = '[form="agent-setting-form"]'
  try {
    savedGraph.current = { id: 'agent-1', nodes: [], edges: [] }
    await render()
    await press('[data-open-settings]')
    // The dialog loads when it is first opened.
    await vi.waitFor(
      () => expect(document.querySelector(saveButton)).toBeTruthy(),
      10_000,
    )
    await press(saveButton)
    await vi.waitFor(() => expect(update).toHaveBeenCalledOnce())

    savedGraph.current = { id: 'agent-2', nodes: [], edges: [] }
    useAgentDraft.setState({ title: 'Typed here' })
    await act(async () => answer(true))
    expect(useAgentDraft.getState().title).toBe('Typed here')
  } finally {
    resetDraft()
    update.mockRestore()
    nativeDialog.restore()
  }
})

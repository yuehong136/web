import { act, type ComponentProps } from 'react'
import { afterEach, beforeEach, expect, it, vi, type Mock } from 'vitest'
import {
  byRole,
  createReactHarness,
} from '@/components/ui/__tests__/helpers/react-harness'
import { setProductLanguage } from '@/locales/i18n'
import { copyToClipboard } from '@/lib/utils'
import { useAgentDraft } from '../../draft'
import { PipelineWorkbenchView } from '../../features/pipeline-workbench/types'
import {
  AgentRuntimeStatus,
  RuntimeWorkbenchView,
} from '../../features/runtime-workbench/types'
import type { RunSummary } from '../../hooks/use-runtime-panel'
import { AgentEditorHeader } from '../agent-editor-header'

vi.mock('@/lib/utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/utils')>()),
  copyToClipboard: vi.fn(async () => {}),
}))

type Props = ComponentProps<typeof AgentEditorHeader>

const view = createReactHarness()
let width: number
let run: RunSummary
let actions: Record<string, Mock<(value?: unknown) => void>>

/** All that the editor of an agent offers. */
const agent = (): Props => ({
  flow: { id: 'agent-1' },
  kind: 'agent',
  title: 'Support',
  onTitleChange: actions.title,
  saveStatus: <span>Saved 10:00</span>,
  runtimeStatus: run.status,
  saving: false,
  autosaves: true,
  problems: 0,
  onBack: actions.back,
  onSave: actions.save,
  onRun: actions.run,
  onPublish: actions.publish,
  onShare: actions.share,
  overview: { id: 'overview', shown: false, onToggle: actions.overview },
  menu: {
    run,
    onOpenRuntime: actions.runtime,
    onOpenExplore: actions.explore,
    onOpenVariables: actions.variables,
    onOpenSettings: actions.settings,
    onOpenWebhook: actions.webhook,
    onOpenHistory: actions.history,
    onExport: actions.export,
  },
})
const render = (props: Partial<Props> = {}) =>
  view.render(<AgentEditorHeader {...agent()} {...props} />)

const nameOf = (element: Element) =>
  element.getAttribute('aria-label') ?? element.textContent
const buttons = () =>
  [...document.querySelectorAll('header button')].map(nameOf)
const button = (name: string) =>
  [...document.querySelectorAll<HTMLElement>('header button')].find(
    (element) => nameOf(element) === name,
  )!
const openMenu = async () => {
  await act(async () => button('More actions').click())
  await vi.waitFor(
    () => expect(byRole('menuitem').length).toBeGreaterThan(0),
    5000,
  )
}
const items = () => byRole('menuitem').map(({ textContent }) => textContent)
const choose = async (name: string) => {
  await openMenu()
  await act(async () =>
    byRole('menuitem')
      .find(({ textContent }) => textContent === name)!
      .click(),
  )
  await vi.waitFor(() => expect(byRole('menuitem')).toHaveLength(0), 5000)
}

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  width = 1100
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    () => new DOMRect(0, 0, width, 52),
  )
  run = {
    status: AgentRuntimeStatus.IDLE,
    currentView: RuntimeWorkbenchView.RUN,
    messageCount: 0,
    hasLogs: false,
  }
  actions = Object.fromEntries(
    'title back save run publish share overview runtime explore variables settings webhook history export'
      .split(' ')
      .map((name) => [name, vi.fn()]),
  )
  useAgentDraft.setState({ phase: 'saved' })
  await setProductLanguage('en-US')
})
afterEach(async () => {
  await view.cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('says on the main button whether there is something to publish, and what the checks found', async () => {
  const last_publish_time = Date.now()
  const state = () =>
    document.querySelector<HTMLElement>('[data-publication]')!.dataset
      .publication

  await render()
  expect(state()).toBe('never')
  expect(buttons()).toContain('Publish')

  await render({ flow: { id: 'agent-1', last_publish_time }, problems: 2 })
  expect(state()).toBe('changed')
  expect(buttons()).toContain('Publish update, checks found 2 problems')

  const flow = { id: 'agent-1', release: true, last_publish_time }
  await render({ flow, problems: 1 })
  expect(state()).toBe('live')
  expect(document.querySelector('[data-publication]')!.textContent).toMatch(
    /^Published · ./,
  )
  await act(async () => button('Published, checks found 1 problem').click())
  expect(actions.publish).toHaveBeenCalledOnce()

  // An edit counts at once, not when it has been saved.
  await act(async () => useAgentDraft.setState({ phase: 'unsaved' }))
  expect(state()).toBe('changed')
})

it('keeps everything the old column offered: the main steps as buttons, the rest in the menu', async () => {
  await render()
  expect(buttons()).toEqual([
    'Back',
    'Overview',
    'Save',
    'Share',
    'Run',
    'Publish',
    'More actions',
  ])
  await openMenu()
  expect(items()).toEqual([
    'Try a conversation',
    'Run logNo run yet',
    'Open the chat page',
    'Name and description',
    'Conversation variables',
    'Version history',
    'Call by webhook',
    'Export JSON',
    'Copy agent ID',
  ])
  expect(
    byRole('group').map(
      (group) =>
        document.getElementById(group.getAttribute('aria-labelledby')!)!
          .textContent,
    ),
  ).toEqual(['Runs', 'Set up', 'Deliver and export'])
  await act(async () => byRole('menuitem')[0].click())
  expect(actions.runtime).toHaveBeenLastCalledWith(
    RuntimeWorkbenchView.CONVERSATION,
  )
  await vi.waitFor(() => expect(byRole('menuitem')).toHaveLength(0), 5000)

  for (const [name, action] of [
    ['Open the chat page', actions.explore],
    ['Name and description', actions.settings],
    ['Conversation variables', actions.variables],
    ['Version history', actions.history],
    ['Call by webhook', actions.webhook],
    ['Export JSON', actions.export],
  ] as const) {
    await choose(name)
    expect(action, name).toHaveBeenCalledOnce()
  }
  await choose('Copy agent ID')
  expect(copyToClipboard).toHaveBeenCalledWith('agent-1')
})

it('opens the log of a run once there is one', async () => {
  run = {
    ...run,
    hasLogs: true,
    lastRunAt: 1,
    status: AgentRuntimeStatus.ERROR,
  }
  await render()
  expect(document.querySelector('[data-slot="status-dot"]')!.textContent).toBe(
    'Failed',
  )
  await choose('Run log')
  expect(actions.runtime).toHaveBeenLastCalledWith(RuntimeWorkbenchView.LOG)
})

it('keeps the focus on Save while it saves, and saves once', async () => {
  await render()
  button('Save').focus()
  await act(async () => button('Save').click())
  await render({ saving: true })
  expect(document.activeElement).toBe(button('Saving...'))
  await act(async () => button('Saving...').click())
  expect(actions.save).toHaveBeenCalledOnce()
})

it('fits a phone: the quiet actions join the menu, run and publish stay', async () => {
  width = 390
  await render()
  expect(buttons()).toEqual(['Back', 'Run', 'Publish', 'More actions'])
  await openMenu()
  expect(items().slice(0, 3)).toEqual(['Save', 'Share', 'Show overview'])
  await act(async () => byRole('menuitem')[0].click())
  expect(actions.save).toHaveBeenCalledOnce()
  await vi.waitFor(() => expect(byRole('menuitem')).toHaveLength(0), 5000)
  await choose('Share')
  expect(actions.share).toHaveBeenCalledOnce()
  await choose('Show overview')
  expect(actions.overview).toHaveBeenCalledOnce()
})

it('offers a pipeline its steps and its result, and nothing it cannot do', async () => {
  run = {
    status: AgentRuntimeStatus.SUCCESS,
    currentView: PipelineWorkbenchView.LOG,
    hasLogs: true,
    outputAvailable: false,
    messageCount: 0,
  }
  await render({
    kind: 'workflow',
    problems: 3,
    onPublish: undefined,
    onShare: undefined,
    menu: {
      run,
      onOpenRuntime: actions.runtime,
      onOpenSettings: actions.settings,
      onExport: actions.export,
    },
  })
  expect(buttons()).toEqual([
    'Back',
    // Nothing else could say so here.
    'Overview, checks found 3 problems',
    'Save',
    'Run',
    'More actions',
  ])
  expect(document.querySelector('[data-publication]')).toBeNull()
  await openMenu()
  expect(items()).toEqual([
    'Processing steps',
    'ResultNo run yet',
    'Name and description',
    'Export JSON',
    'Copy agent ID',
  ])
  await act(async () => byRole('menuitem')[0].click())
  expect(actions.runtime).toHaveBeenCalledWith(PipelineWorkbenchView.LOG)
})

it('shows in a host page what the host allows, with Save in reach at any width', async () => {
  width = 390
  await render({
    autosaves: false,
    onBack: undefined,
    onRun: undefined,
    onPublish: undefined,
    onShare: undefined,
    overview: undefined,
    menu: { run },
  })
  expect(buttons()).toEqual(['Save', 'More actions'])
  await openMenu()
  expect(items()).toEqual(['Copy agent ID'])
})

import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  GenerateTaskStatus as State,
  GenerateTaskType as Kind,
  type TraceInfo,
} from '@/hooks/use-generate-task'
import { TaskDock } from '../task-dock'

vi.mock('react-i18next', async (original) => ({
  ...(await original<typeof import('react-i18next')>()),
  useTranslation: () => ({ t: (key: string) => key }),
}))

function trace(id: string, progress: number): TraceInfo {
  return {
    id,
    progress,
    progress_msg: 'Start\nLast line\n',
    begin_at: '',
    create_date: '',
    update_date: '',
    process_duration: 1,
    task_type: id,
  }
}

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>
const run = vi.fn()
const pause = vi.fn()
const remove = vi.fn()
beforeEach(() => {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.clearAllMocks()
})

async function render(
  graphStatus: State,
  raptorStatus: State,
  graphTrace: TraceInfo | null = null,
  raptorTrace: TraceInfo | null = null,
) {
  await act(async () => {
    root.render(
      <MemoryRouter>
        <TaskDock
          kbId="library"
          graphStatus={graphStatus}
          raptorStatus={raptorStatus}
          graphTrace={graphTrace}
          raptorTrace={raptorTrace}
          onRun={run}
          onPause={pause}
          onDelete={remove}
        />
      </MemoryRouter>,
    )
  })
}

it('puts the failure first, renders progress only for a running task and dispatches to each original target', async () => {
  await render(
    State.Running,
    State.Failed,
    trace('graph', 0.999),
    trace('raptor', -1),
  )
  const [failed, running] = host.querySelectorAll('fieldset')
  expect(failed.getAttribute('aria-label')).toContain('types.raptor.label')
  expect(failed.querySelector('progress')).toBeNull()
  expect(running.querySelector('progress')?.value).toBe(99)
  const log = failed.querySelector<HTMLButtonElement>('button[aria-controls]')!
  expect(log.textContent).toContain('Last line')
  expect(log.textContent).not.toContain('Start')
  await act(async () => log.click())
  const panel = document.getElementById(log.getAttribute('aria-controls')!)!
  expect(panel.hidden).toBe(false)
  expect(panel.textContent).toBe('Start\nLast line\n')
  expect(run).not.toHaveBeenCalled()
  await act(async () => failed.querySelector('button')!.click())
  await act(async () => running.querySelector('button')!.click())
  expect(run).toHaveBeenCalledExactlyOnceWith(Kind.Raptor)
  expect(pause).toHaveBeenCalledExactlyOnceWith('graph', Kind.Graph)
  expect(remove).not.toHaveBeenCalled()
})

it('does not fabricate tasks or progress, and initially folds prior results', async () => {
  await render(State.Start, State.Start)
  expect(host.querySelector('[data-slot="generate-task-dock"]')).toBeNull()
  await render(State.Completed, State.Start, trace('graph', 1))
  const toggle = host.querySelector<HTMLButtonElement>(
    '[data-slot="trace-collapsible-trigger"]',
  )!
  expect(toggle.getAttribute('aria-expanded')).toBe('false')
  expect(host.querySelectorAll('fieldset')).toHaveLength(1)
  await act(async () => toggle.click())
  expect(toggle.getAttribute('aria-expanded')).toBe('true')
  await render(State.Running, State.Start)
  expect(host.querySelector('progress')).toBeNull()
  expect(host.querySelector('fieldset button')?.hasAttribute('disabled')).toBe(
    true,
  )
  expect(run).not.toHaveBeenCalled()
  expect(pause).not.toHaveBeenCalled()
})

it('links a finished graph to its result on the compilation page', async () => {
  await render(State.Completed, State.Completed)
  const [graph, raptor] = host.querySelectorAll('fieldset')
  const link = graph.querySelector('a')!
  expect(link.textContent).toBe('knowledge.documents.generate.viewResult')
  expect(link.getAttribute('href')).toBe(
    '/knowledge/library/compilation?view=structure&kind=graph',
  )
  expect(raptor.querySelector('a')).toBeNull()
  await render(State.Failed, State.Running)
  expect(host.querySelector('fieldset a')).toBeNull()
})

it('reveals new work after a completed queue but never overrides an explicit fold', async () => {
  const graph = trace('graph', 1)
  await render(State.Completed, State.Start, graph)
  const toggle = host.querySelector<HTMLButtonElement>(
    '[data-slot="trace-collapsible-trigger"]',
  )!
  expect(toggle.getAttribute('aria-expanded')).toBe('false')
  await render(State.Completed, State.Running, graph, trace('raptor', 0.1))
  expect(toggle.getAttribute('aria-expanded')).toBe('true')
  await act(async () => toggle.click())
  await render(State.Completed, State.Running, graph, trace('raptor', 0.7))
  await render(State.Completed, State.Failed, graph, trace('raptor', -1))
  expect(toggle.getAttribute('aria-expanded')).toBe('false')
  expect(toggle.textContent).toContain(
    'knowledge.documents.generate.status.failed',
  )
})

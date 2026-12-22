import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { creative, newId } from '@/api/creative'
import type { ListedProject } from '@/api/creative-document'
import { ProjectChoices } from '../project-choices'

const time = new Date().toISOString()
const layers = [8, 1, 2, 3, 4, 0]
const project: ListedProject = {
  title: 'Lan',
  id: newId(),
  updated_at: time,
  branches: layers.map((count, index) => ({
    id: newId(),
    title: 'Branch ' + index,
    cover_id: newId(),
    clips: 1,
    layers: count,
    frames: 72,
    updated_at: time,
    head_label: 'Pose ' + index,
    head: index + 1,
    board_preview: count
      ? { revision_id: newId(), frozen_id: index ? newId() : null }
      : undefined,
  })),
}

let host: HTMLDivElement, root: Root, cache: QueryClient
const select = vi.fn()
const read = () => [...host.querySelectorAll('button')]
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  cache = new QueryClient()
  vi.spyOn(creative, 'projects').mockResolvedValue([project])
  vi.spyOn(creative, 'content').mockImplementation(() => new Promise(() => {}))
  vi.spyOn(creative, 'boardPoster').mockImplementation(
    () => new Promise(() => {}),
  )
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  cache.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  select.mockReset()
})

async function show(scope: 'board' | 'story', total: number) {
  await act(async () =>
    root.render(
      <QueryClientProvider client={cache}>
        <ProjectChoices owner="A" select={select} scope={scope} />
      </QueryClientProvider>,
    ),
  )
  await vi.waitFor(async () => {
    await act(async () => new Promise<void>((r) => setTimeout(r, 1)))
    expect(read()).toHaveLength(total)
  })
}

it('shows the chosen board instead of a clip or old layer, and filters by version name', async () => {
  await show('board', 5)
  expect(read()[0].querySelector('strong')?.textContent).toBe('Pose 0')
  expect(read()[0].textContent).toContain('Lan')
  const first = project.branches[0]
  expect(creative.boardPoster).toHaveBeenCalledTimes(1)
  expect(creative.boardPoster).toHaveBeenCalledWith(
    project.id,
    first.board_preview!.revision_id,
    expect.any(AbortSignal),
  )
  expect(vi.mocked(creative.content).mock.calls.map((call) => call[1])).toEqual(
    project.branches.slice(1, -1).map((b) => b.board_preview?.frozen_id),
  )
  const field = host.querySelector('input')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(field, 'pOsE 3')
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(read()).toHaveLength(1)
  await act(async () => read()[0].click())
  expect(select).toHaveBeenCalledWith({
    pid: project.id,
    bid: project.branches[3].id,
  })
})
it('keeps timeline posters and includes branches with no board when choosing shots', async () => {
  await show('story', 6)
  expect(creative.boardPoster).not.toHaveBeenCalled()
  expect(vi.mocked(creative.content).mock.calls.map((call) => call[1])).toEqual(
    project.branches.map((b) => b.cover_id),
  )
})

it('leads with the saved pose when two independent projects have the same title', async () => {
  vi.mocked(creative.projects).mockResolvedValueOnce([
    { ...project, branches: [project.branches[0]] },
    { ...project, id: newId(), branches: [project.branches[1]] },
  ])
  await show('board', 2)
  expect(read().map((b) => b.querySelector('strong')?.textContent)).toEqual([
    'Pose 0',
    'Pose 1',
  ])
})

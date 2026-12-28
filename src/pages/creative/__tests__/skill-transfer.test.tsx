import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { createMemoryRouter, type Location } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'
import { newId } from '@/api/creative'
import { studioSkills } from '@/api/creative-skills'
import type { SkillCard } from '@/api/creative-recipes'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import {
  incomingChoice,
  transferLink,
  transferStart,
  trialTargets,
} from '../skill-transfer'
import { requestedSkill, removedTransfer } from '../use-transfer-address'
import { TransferLanding } from '../skill-transfer-landing'
import { LeaveGuard } from '../versions'
import { isDirty, type DeskStore } from '../desk'
import { newLayer } from '../edit-policy'
import { pack } from '../skill-model'
import { SessionProvider, useSession } from '../session'
import { data, caps, rev, space } from './studio-fixtures'

const enabled = { ...caps, skills: true, shoots: true }
const move: SkillCard = {
  id: newId(),
  series_id: newId(),
  number: 2,
  mine: true,
  binding: null,
  created_at: rev.created_at,
  visibility: 'private',
  package: pack('Secret move', {
    tool: 'camera/1',
    points: [
      { at: 0, x: 100, y: 500, zoom: 105 },
      { at: 8500, x: 650, y: 500, zoom: 140 },
      { at: 10000, x: 650, y: 500, zoom: 140 },
    ],
    hold: { edge: 'end', frames: 8 },
  }),
}
const title: SkillCard = {
  ...move,
  id: newId(),
  series_id: newId(),
  package: pack('Caption', {
    tool: 'title/1',
    patterns: ['「{text}」', '{text} · II'],
  }),
}
const second = rev.document.clips[1].id
const link = transferLink(data, move, second)
const url = new URL(link, 'https://local.test')
const pin = requestedSkill(url.searchParams)!

it('identifies a placement by id on a fresh revision, includes no recipe, captions or source media', () => {
  expect([...url.searchParams.keys()]).toEqual([
    'branch',
    'transfer',
    'series',
    'base',
    'target',
  ])
  expect(url.pathname).toBe('/creative/' + data.project.id)
  expect(pin).toEqual({
    series: move.series_id,
    edition: move.id,
    target: second,
    base: rev.id,
  })
  const next = structuredClone(data)
  const { clips, shots } = next.revision.document
  shots[1].title = shots[0].title
  clips[0].frames = 48
  clips[1].frames = 360
  const [a, b] = trialTargets(next, enabled, move)
  expect(a.source.name).toEqual(b.source.name)
  expect(b.range).toEqual({ start: 0, end: 288, frame: 0 })
  expect(a.plan.keys.map((k) => k.at)).toEqual([0, 40, 47])
  expect(b.plan.keys.map((k) => k.at)).toEqual([0, 280, 287])
  const start = transferStart(next, enabled, pin, move)
  expect(start).toEqual({
    mode: 'cut',
    pid: space.pid,
    branch: rev.branch_id,
    goal: '',
    transfer: { ...pin, frame: 48 },
  })
  expect(incomingChoice(start?.transfer, rev.id, b.source)).toBe(move.id)
  expect(incomingChoice(start?.transfer, rev.id, a.source)).toBeUndefined()
  expect(incomingChoice(start?.transfer, newId(), b.source)).toBeUndefined()
  clips[1].locked = true
  expect(trialTargets(next, enabled, move)[1].plan.error).toBe(
    'placement_locked',
  )
  expect(transferStart(next, enabled, pin, move)).toBeUndefined()
  clips[1].locked = false
  clips[1].frames = 8
  expect(trialTargets(next, enabled, move)[1].plan.error).toBe('skill_hold_fit')
  expect(transferStart(next, enabled, pin, move)).toBeUndefined()
})

it('uses only the visible destination layer text and refuses overflow or locks', () => {
  const next = structuredClone(data)
  const caption = newLayer('text', { text: 'LAN' })
  next.revision.document.board.layers = [
    newLayer('text', { text: 'invisible', visible: false }),
    newLayer('text', { text: 'transparent', opacity: 0 }),
    caption,
  ]
  const intent = {
    ...pin,
    series: title.series_id,
    edition: title.id,
    target: caption.id,
  }
  const items = trialTargets(next, enabled, title)
  expect(items).toHaveLength(1)
  expect(items[0].plan.titles).toEqual(['「LAN」', 'LAN · II'])
  expect(transferStart(next, enabled, intent, title)).toMatchObject({
    mode: 'board',
    transfer: { target: caption.id, frame: 0 },
  })
  caption.text = 'a'.repeat(279)
  expect(trialTargets(next, enabled, title)[0].plan.error).toBe('skill_fit')
  expect(transferStart(next, enabled, intent, title)).toBeUndefined()
  caption.visible = false
  expect(trialTargets(next, enabled, title)).toHaveLength(0)
  expect(transferStart(next, enabled, intent, title)).toBeUndefined()
})

it('refuses stale, shared, paid and conflicting requests before a trial', () => {
  for (const key of ['base', 'series', 'target', 'edition'])
    expect(
      transferStart(data, enabled, { ...pin, [key]: newId() }, move),
    ).toBeUndefined()
  for (const key of ['skills', 'media', 'shoots'])
    expect(
      transferStart(data, { ...enabled, [key]: false }, pin, move),
    ).toBeUndefined()
  for (const card of [
    { ...move, mine: false },
    { ...move, visibility: 'retired' as const },
    { ...move, package: pack('Paid', { tool: 'ideas/1', guide: 'Sample' }) },
    {
      ...move,
      binding: { id: newId(), provider: 'Studio', name: 'A', instance: 'B' },
    },
  ])
    expect(transferStart(data, enabled, pin, card)).toBeUndefined()
  for (const key of url.searchParams.keys()) {
    const params = new URLSearchParams(url.search)
    params.append(key, params.get(key)!)
    expect(requestedSkill(params)).toBeUndefined()
    params.delete(key)
    expect(requestedSkill(params)).toBeUndefined()
    params.append(key, 'invalid')
    expect(requestedSkill(params)).toBeUndefined()
  }
  for (const key of ['mission', 'team', 'review', 'render']) {
    const params = new URLSearchParams(url.search)
    params.append(key, newId())
    expect(requestedSkill(params)).toBeUndefined()
  }
})

it('permits cleanup only for the exact pin without changing project, branch, other parameters or hash', () => {
  const from: Location = {
    pathname: url.pathname,
    search: url.search + '&panel=left',
    hash: '#edit',
    state: null,
    key: 'entry',
  }
  const to = { ...from, search: '?branch=' + rev.branch_id + '&panel=left' }
  const incoming = { ...pin, frame: 0 }
  expect(removedTransfer(from, to, incoming)).toBe(true)
  for (const patch of [
    { hash: '' },
    { pathname: '/creative/' + newId() },
    { search: '?branch=' + rev.branch_id },
    { search: '?branch=' + newId() + '&panel=left' },
  ])
    expect(removedTransfer(from, { ...to, ...patch }, incoming)).toBe(false)
  expect(removedTransfer(from, to)).toBe(false)
  for (const key of ['base', 'edition', 'series', 'target'])
    expect(removedTransfer(from, to, { ...incoming, [key]: newId() })).toBe(
      false,
    )
})

async function mounted(
  element: React.ReactNode,
  entry: string,
  run: (
    router: ReturnType<typeof createMemoryRouter>,
    host: HTMLDivElement,
  ) => Promise<void>,
) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const dialog = stubNativeDialog()
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  const cache = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const router = createMemoryRouter([{ path: '/creative/:pid', element }], {
    initialEntries: [entry],
  })
  try {
    await act(async () =>
      root.render(
        <QueryClientProvider client={cache}>
          <RouterProvider router={router} />
        </QueryClientProvider>,
      ),
    )
    await run(router, host)
  } finally {
    await act(async () => root.unmount())
    router.dispose()
    cache.clear()
    host.remove()
    dialog.restore()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  }
}

it('waits for a verified edition, never quotes a trial, and rejects stale links before reading the skill', async () => {
  const accept = vi.fn()
  const landing = (
    <TransferLanding
      owner={space.owner}
      caps={enabled}
      data={data}
      accept={accept}
    />
  )
  const request = vi.spyOn(studioSkills, 'transferable').mockResolvedValue(move)
  await mounted(landing, link.replace(rev.id, newId()), async (_, host) => {
    expect(request).not.toHaveBeenCalled()
    expect(accept).not.toHaveBeenCalled()
    expect(host.querySelector('[role=alert]')).toBeTruthy()
    expect(host.querySelector('a')?.search).toBe('?branch=' + rev.branch_id)
  })
  const read = vi.spyOn(studioSkills, 'transferable').mockResolvedValue(move)
  const quote = vi.spyOn(studioSkills, 'quote')
  await mounted(landing, link, async () => {
    await vi.waitFor(async () => {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 8))
      })
      expect(accept).toHaveBeenCalledWith(
        transferStart(data, enabled, pin, move),
      )
    })
    expect(read).toHaveBeenCalledTimes(1)
    expect(quote).not.toHaveBeenCalled()
  })
})

it('keeps the link during trial, consumes it on adoption, then still protects unsaved work across branches', async () => {
  const start = transferStart(data, enabled, pin, move)
  let desk!: DeskStore
  function Probe() {
    desk = useSession().store
    return <LeaveGuard />
  }
  const element = (
    <SessionProvider space={space} data={data} caps={enabled} start={start}>
      <Probe />
    </SessionProvider>
  )
  await mounted(element, link + '&panel=left#edit', async (router) => {
    expect(desk.getState()).toMatchObject({
      focus: second,
      frame: rev.document.clips[0].frames,
      directing: true,
      crafting: true,
      playing: false,
    })
    await act(async () => {
      expect(
        desk.getState().audition('swap', (doc) => ({
          document: {
            ...doc,
            shots: doc.shots.map((s, i) =>
              i === 1 ? { ...s, title: 'New take' } : s,
            ),
          },
          focus: second,
        })),
      ).toBe(true)
    })
    expect(router.state.location.search).toContain('transfer=')
    await act(async () => desk.getState().adopt())
    expect(isDirty(desk.getState())).toBe(true)
    expect(router.state.location).toMatchObject({
      search: '?branch=' + rev.branch_id + '&panel=left',
      hash: '#edit',
    })
    expect(router.state.historyAction).toBe('REPLACE')
    expect(router.state.blockers.size).toBe(0)
    await act(async () => {
      await router.navigate(url.pathname + '?branch=' + newId(), {
        replace: true,
      })
    })
    expect(router.state.location.search).toContain(rev.branch_id)
    expect([...router.state.blockers.values()][0]?.state).toBe('blocked')
  })
})

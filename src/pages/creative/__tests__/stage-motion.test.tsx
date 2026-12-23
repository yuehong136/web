import { act, useLayoutEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { jobs } from '@/api/creative-jobs'
import { newId } from '@/api/creative'
import { stageAPI } from '@/api/creative-stage'
import { emptyTake } from '@/pages/creative/stage/curves'
import {
  pickContact,
  locateContact,
  dragContact,
  contactBlocks,
  moveTarget,
} from '@/pages/creative/stage/contact-view'
import { ContactLanes } from '@/pages/creative/stage/contact-lanes'
import { ContactWarning } from '@/pages/creative/stage/contact-editor'
import type { Contacts } from '@/api/creative-contacts'
import { Inspector } from '@/pages/creative/stage/inspector'
import { useStage, type Stage } from '@/pages/creative/stage/use-stage'
import {
  SessionProvider,
  useTimeline,
  useSession,
} from '@/pages/creative/session'
import { sampleBvh } from './bvh-fixture'
import { caps, data, space } from './studio-fixtures'

let host: HTMLDivElement, root: Root, client: QueryClient, current: Stage
let desk: ReturnType<typeof useSession>['store']
const noop = () => {}
function Screen() {
  const { store } = useSession()
  const s = useStage({
    save: noop,
    back: noop,
    board: noop,
    subject: useTimeline().video[0],
  })
  useLayoutEffect(() => {
    current = s
    desk = store
  })
  return (
    <>
      <Inspector s={s} />
      <ContactLanes s={s} curves={noop} />
      <ContactWarning s={s} />
    </>
  )
}
beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  vi.spyOn(jobs, 'list').mockResolvedValue([])
  vi.spyOn(jobs, 'planners').mockResolvedValue({
    items: [
      { id: newId(), name: 'Director', provider: 'OpenAI', instance: 'one' },
    ],
    max_output: 1000,
  })
  vi.spyOn(stageAPI, 'catalog').mockResolvedValue({
    available: true,
    engine: 'bpy',
    build: 'a'.repeat(64),
    max_frames: 144,
    locomotion: true,
    choices: [],
    cast: [{ rig: 'lan/1', label: 'Lan', asset: 'a'.repeat(64) }],
  })
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const snapshot = structuredClone(data)
  const c = snapshot.revision.document.clips[0]
  c.frames = 120
  c.performance = emptyTake(c.frames)
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <SessionProvider
            caps={{ ...caps, blender: true }}
            data={snapshot}
            space={space}
          >
            <Screen />
          </SessionProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    )
  })
  await vi.waitFor(async () => {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(host.querySelector('.pg-direct-options')).toBeTruthy()
  })
})
afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
  host.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
it('mounts director modes before a camera plan exists and selects the grounded model only on intent', async () => {
  const launch = host.querySelector<HTMLButtonElement>(
    '.pg-direct-options button',
  )
  expect(launch).toBeTruthy()
  expect(current.brief.target).toBe('pgEntire')
  await act(async () => launch!.click())
  expect(current.brief.target).toBe('pgWalkAI')
  expect(current.brief.text).toBeTruthy()
  expect(current.selected).toBeNull()
  expect(current.active).toBeNull()
})
const click = async (selector: string) => {
  const control = host.querySelector<HTMLButtonElement>(selector)
  expect(control?.disabled).toBe(false)
  await act(async () => control!.click())
}
it('keeps a movement outside the cut during comparison and applies only on request', async () => {
  const basis = current.current
  const draft = {
    ...basis,
    tracks: { liftL: [{ frame: 20, value: 29, ease: 'smooth' as const }] },
  }
  const preview = vi.spyOn(stageAPI, 'movement').mockResolvedValue(draft)
  await act(async () => current.visit('pgMoves'))
  await click('.pg-moves button')
  expect(preview).toHaveBeenCalledTimes(1)
  expect(current.take).toEqual(draft)
  expect(current.current).toBe(basis)
  expect(current.editable).toBe(false)
  await act(async () => current.pair('full'))
  expect(current.reference).toBe(basis)
  expect(current.full).toBe(true)
  await act(async () => current.visit('pgCamera'))
  expect(current.take).toBe(basis)
  expect(current.compare).toBe(false)
  await act(async () => current.visit('pgMoves'))
  await click('.pg-moves button')
  await click('.pg-rehearsal .pg-row:last-child button:last-child')
  expect(current.current).toEqual(draft)
  expect(current.audition).toBeNull()
  expect(current.editable).toBe(true)
})
it('stores a named candidate without changing the shot, camera or importing file names, with undo and redo', async () => {
  const before = current.current
  const draft = {
    ...before,
    tracks: {
      liftL: [{ frame: 20, value: 29, ease: 'smooth' as const }],
      distance: [{ frame: 20, value: 250, ease: 'smooth' as const }],
    },
  }
  const original = desk.getState().doc
  await act(async () => {
    current.visit('pgMoves')
  })
  await act(async () => current.auditionMove('local-file.bvh', draft))
  await click('.pg-stash')
  expect(
    host.querySelector<HTMLInputElement>('.pg-motion-title input')?.value,
  ).not.toContain('.bvh')
  await click('.pg-motion-title button:last-child')
  const saved = desk.getState().doc
  expect(saved.clips).toBe(original.clips)
  expect(saved.motions).toHaveLength(1)
  expect(saved.motions![0].tracks).toEqual({ liftL: draft.tracks.liftL })
  expect(current.take).toBe(draft)
  expect(current.current).toBe(before)
  expect(host.querySelector('.pg-stashed')).toBeTruthy()
  await act(async () => {
    desk.getState().undo()
  })
  expect(desk.getState().doc.motions).toBeUndefined()
  expect(host.querySelector('.pg-stash')).toBeTruthy()
  await act(async () => {
    desk.getState().undo(true)
    current.preview(null)
  })
  expect(desk.getState().doc).toEqual(saved)
  expect(current.take).toBe(before)
})
it('aborts a pending rehearsal if the inspector changes and prevents a late result from being applied', async () => {
  const pending = Promise.withResolvers<typeof current.current>()
  const api = vi.spyOn(stageAPI, 'movement').mockReturnValue(pending.promise)
  await act(async () => current.visit('pgMoves'))
  await click('.pg-moves button')
  const signal = api.mock.calls[0][2]!
  expect(signal.aborted).toBe(false)
  await act(async () => current.visit('pgRig'))
  expect(signal.aborted).toBe(true)
  await act(async () => {
    pending.resolve(current.current)
    current.visit('pgMoves')
  })
  expect(current.audition).toBeNull()
})

const step = (start: number, end: number, x: number, z = 0) => ({
  start,
  end,
  x,
  z,
  yaw: 0,
})
it('jumps to the measured frame within the correct foot support and handoff without editing', async () => {
  await act(async () => {
    current.change((take) => ({ ...take, contacts: contact }))
  })
  const saved = current.current
  await act(async () => {
    locateContact(current, 'L', 74)
  })
  expect(current.anchors.point).toEqual({ lane: 'L', index: 1 })
  expect(current.frame).toBe(74)
  await act(async () => {
    locateContact(current, 'grasp', 36)
  })
  expect(current.anchors.point).toEqual({ lane: 'grasp', index: 0 })
  expect(current.frame).toBe(36)
  await act(async () => {
    locateContact(current, 'R', 120)
  })
  expect(current.frame).toBe(36)
  expect(current.current).toBe(saved)
})
const contact: Contacts = {
  version: 'contacts/1',
  floor: {
    clearance: 55,
    L: [step(0, 35, 160), step(50, 120, 160, 300)],
    R: [step(0, 71, -160), step(86, 120, -160, 300)],
  },
  grasp: {
    side: 'L',
    x: 370,
    y: 1230,
    z: 408,
    start: 24,
    touch: 32,
    lift: 37,
    end: 47,
  },
}
it('picks a support span, keeps the floor on its plane, rejects invalid steps and honors locked lanes', async () => {
  await act(async () => {
    current.change((t) => ({ ...t, contacts: contact }))
  })
  await click('.pg-stance[data-effector=L] button:last-child')
  expect(current.anchors.section).toBe('pgTouches')
  expect(current.frame).toBe(50)
  expect(current.anchors.point).toEqual({ lane: 'L', index: 1 })
  const t = current.current
  expect(moveTarget(t, current.anchors.point!, { start: 78 })).toBe(t)
  expect(moveTarget(t, current.anchors.point!, { z: 2000 })).toBe(t)
  await act(async () =>
    dragContact(current, current.anchors.point!, 0.113, 5, 0.29, 17),
  )
  const edited = current.current
  expect(edited.contacts?.floor?.L[1]).toEqual(step(50, 120, 113, 290))
  expect(edited.contacts?.grasp).toEqual(t.contacts?.grasp)
  expect(edited.tracks).toEqual(t.tracks)
  await act(async () => {
    current.change((v) => ({ ...v, pins: ['kneeL'] }))
  })
  const locked = current.current
  await act(async () =>
    dragContact(current, { lane: 'R', index: 0 }, 0.2, 0, 0.2, 18),
  )
  expect(current.current).toBe(locked)
  expect(
    host.querySelector<HTMLInputElement>('.pg-contact-fields input')?.disabled,
  ).toBe(true)
})

it('opens a one-second direction with a fixed reach and leaves prior keys unchanged until approval', async () => {
  await act(async () => {
    current.change((t) => ({
      ...t,
      contacts: contact,
      tracks: { liftL: [{ frame: 0, value: 16, ease: 'smooth' }] },
    }))
  })
  const take = current.current
  await click('.pg-stance[data-effector=grasp] button')
  expect(current.frame).toBe(32)
  await click('.pg-target-sheet >button')
  expect(current.brief.target).toBe('pgRetime')
  expect(current.selected).toEqual({ start: 24, end: 48 })
  expect(current.current).toBe(take)
  await act(async () =>
    dragContact(current, { lane: 'grasp', index: 0 }, 0.7, 1.1, 0.1, 19),
  )
  expect(current.current).toBe(take)
})

it('shows a reach warning only on the measured performance and seeks its largest error', async () => {
  await act(async () => {
    current.change((t) => ({ ...t, contacts: contact }))
  })
  await act(async () =>
    current.reportScan({
      take: current.take,
      aspect: 16 / 9,
      asset: current.source?.asset,
      minimum: [],
      risks: [],
      anchors: {
        L: { mm: 0.02, frame: 8, samples: 45 },
        grasp: { mm: 80, frame: 35, samples: 6 },
      },
    }),
  )
  await click('.pg-anchor-alert')
  expect(current.frame).toBe(35)
  expect(current.anchors.point?.lane).toBe('grasp')
  await act(async () =>
    dragContact(current, current.anchors.point!, 0.4, 1.2, 0.4, 21),
  )
  expect(host.querySelector('.pg-anchor-alert')).toBeNull()
  expect(current.take.contacts?.grasp).toMatchObject({
    x: 400,
    y: 1200,
    z: 400,
    touch: 32,
    lift: 37,
  })
})

it('projects repeated and skipped source ticks without inventing contact in a cropped clip', () => {
  const hand = (ticks: number[]) =>
    contactBlocks(
      { ...contact, clock: { span: 120, ticks } },
      ticks.length,
    ).find((v) => v.lane === 'grasp')
  expect(hand([30, 32, 32, 33, 37, 37, 38])).toMatchObject({
    start: 0,
    onset: 1,
    release: 5,
    end: 7,
  })
  expect(hand([30, 31, 38, 39])).toMatchObject({ gripState: 'pgNoHoldSample' })
  expect(hand([0, 12, 23])).toMatchObject({ gripState: 'pgOnTable' })
  expect(hand([40, 43, 60])).toMatchObject({ gripState: 'pgInHand' })
})

it('does not move the selection or the contact point during an unsaved audition', async () => {
  const draft = { ...current.current, contacts: contact }
  await act(async () => current.visit('pgMoves'))
  await act(async () => current.auditionMove('test', draft))
  const at = current.frame
  await act(async () => pickContact(current, { lane: 'L', index: 1 }))
  expect(current.frame).toBe(at)
  expect(current.anchors.point).toBeUndefined()
  expect(current.take).toBe(draft)
  expect(current.current.contacts).toBeUndefined()
})

it.each([false, true])(
  'previews joints locally, selects the placement boundary and only sends coordinates (pedestal %s)',
  async (placed) => {
    await act(async () => {
      if (placed) current.change((t) => ({ ...t, contacts: contact }))
      current.visit('pgMoves')
      current.anchors.open('pgMap')
    })
    const before = current.current
    const api = vi.spyOn(stageAPI, 'retarget').mockResolvedValue({
      draft: before,
      source_frames: 3,
      scale: 1,
      limited: [],
      ground: 'detected',
    })
    const file = new File([sampleBvh()], 'private-take.bvh')
    if (!file.text)
      Object.defineProperty(file, 'text', { value: async () => sampleBvh() })
    const input = host.querySelector<HTMLInputElement>('input[type=file]')!
    Object.defineProperty(input, 'files', { value: [file] })
    await act(async () => {
      input.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await vi.waitFor(async () => {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0))
      })
      expect(host.querySelector('.pg-source-plot')).toBeTruthy()
    })
    expect(api).not.toHaveBeenCalled()
    expect(
      host.querySelectorAll('.pg-source-plot path').length,
    ).toBeGreaterThanOrEqual(3)
    const trigger = host.querySelector('.pg-assignment')
      ?.nextElementSibling as HTMLButtonElement
    await act(async () => {
      trigger.click()
    })
    expect(api).toHaveBeenCalledTimes(1)
    const request = api.mock.calls[0][1]
    expect(request.alignment).toBe(placed ? 'end' : 'start')
    expect(request.joints.samples.map((r) => r[2])).toEqual([0, 200, 400])
    expect(JSON.stringify(request)).not.toMatch(
      /bvh|mixamorig|HIERARCHY|private-take/i,
    )
    expect(current.current).toBe(before)
    expect(current.audition?.fit?.ground).toBe('detected')
    const review = host.querySelector<HTMLElement>('.pg-rehearsal')!
    expect(document.activeElement).toBe(review)
    expect(review.nextElementSibling).toBe(
      host.querySelector('.pg-source-scope'),
    )
    const slider = host.querySelector<HTMLElement>(
      '.pg-source-scope input[type=range]',
    )!
    await act(async () => {
      slider.focus()
      current.seek(119)
    })
    expect(document.activeElement).toBe(slider)
    expect(current.frame).toBe(119)
  },
)

it('authors an independent stance and handoff from the fitted actor and can add and merge a step', async () => {
  const at = {
    L: { x: 170, z: 25, yaw: -8 },
    R: { x: -170, z: 39, yaw: 4 },
    grip: { side: 'L' as const, x: 380, y: 1240, z: 431 },
  }
  const publish = () =>
    current.reportScan({
      take: current.take,
      aspect: 16 / 9,
      asset: current.source?.asset,
      minimum: [],
      risks: [],
      positions: Array.from({ length: 120 }, () => at),
    })
  await act(async () => {
    current.visit('pgMoves')
    current.anchors.open('pgTouches')
    current.seek(32)
    publish()
  })
  await click('.pg-contact-create > button')
  expect(current.current.contacts?.floor?.L).toEqual([
    { ...at.L, start: 0, end: 120 },
  ])
  const idle = current.current
  await click('.pg-step-actions button')
  expect(current.current.contacts?.floor?.L).toEqual([
    { ...at.L, start: 0, end: 24 },
    { ...at.L, start: 32, end: 120 },
  ])
  await click('.pg-step-actions button:last-child')
  expect(current.current).toEqual(idle)
  await act(async () => publish())
  await click('.pg-contact-create > button')
  expect(current.current.contacts?.grasp).toMatchObject({
    ...at.grip,
    start: 24,
    touch: 32,
    lift: 37,
    end: 47,
  })
  expect(current.current.contacts?.floor).toEqual(idle.contacts?.floor)
  expect(current.current.tracks).toEqual({})
  expect(host.querySelector('.pg-contact-create')).toBeNull()
})

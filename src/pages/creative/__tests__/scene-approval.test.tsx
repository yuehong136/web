import { act, useLayoutEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Offer } from '@/api/creative-runs'
import { creative, newId } from '@/api/creative'
import { CueAudio } from '../cue-audio'
import { recordingsFor, sourceOptions } from '../voice-sources'
import { buildSearchGroups } from '@/components/ui/select-with-search.utils'
import { setProductLanguage } from '@/locales/i18n'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import { SceneApproval } from '../scene-approval'
import { SessionProvider, useSession } from '../session'
import { type DeskStore, isDirty } from '../desk'
import { indexCut } from '../timeline'
import { groupShots, sceneTree } from '../scene-tree'
import { changeLine, createLine } from '../scene-edits'
import { audio, caps, data, documentA, library, space } from './studio-fixtures'

import { captionFile, vttFor } from '../scene-captions'
import { reviewIndex } from '../review-room'
import { makeBatch } from '../scene-work'

const grouped = groupShots(documentA, 'Episode')
const clip = grouped.clips[0]
const cue = createLine(clip, 0, 'Wind')
const doc = changeLine(grouped, clip.id, cue)
const tree = sceneTree(doc, indexCut(doc, library))
const source = {
  ...audio,
  origin: { kind: 'voice' as const, source_id: cue.id, revision_id: newId() },
}
const snapshot = {
  ...data,
  revision: { ...data.revision, document: doc },
  assets: data.assets.map((a) => (a.id === audio.id ? source : a)),
}
const offer: Offer = {
  key: newId(),
  selection: {
    revision_id: data.revision.id,
    voice: 'marin',
    mode: 'voice',
    language: 'zh',
    model_id: newId(),
    targets: [cue.id],
    fields: [],
  },
  plan: {
    proof: 'e'.repeat(64),
    model: 'gpt-realtime-2.1-mini',
    steps: [
      {
        target_id: cue.id,
        scene_id: clip.script!.scene_id!,
        clip_id: clip.id,
        characters: 4,
        samples: cue.end - cue.start,
        state: 'pending',
        estimate_micros: 60,
        cached: false,
        alternative: { asset_id: audio.id, version: 1 },
        previous_unknown: true,
      },
    ],
  },
}
let root: Root,
  host: HTMLDivElement,
  dialog: ReturnType<typeof stubNativeDialog>,
  store: DeskStore,
  client: QueryClient
const close = vi.fn(),
  approve = vi.fn()
function Test() {
  const s = useSession()
  useLayoutEffect(() => {
    store = s.store
  }, [s.store])
  return (
    <SceneApproval
      value={offer}
      tree={tree}
      pending={false}
      stale={false}
      error={null}
      close={close}
      approve={approve}
    />
  )
}
beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  host = document.createElement('div')
  document.body.append(host)
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  dialog = stubNativeDialog()
  root = createRoot(host)
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <SessionProvider
            data={snapshot}
            caps={{ ...caps, production: true }}
            space={space}
          >
            <Test />
          </SessionProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  )
})
afterEach(async () => {
  await act(async () => root.unmount())
  dialog.restore()
  host.remove()
  client.clear()
  vi.restoreAllMocks()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})
const button = (name: string) =>
  Array.from(
    document.querySelectorAll<HTMLButtonElement>('dialog button'),
  ).find(
    (b) => (b.getAttribute('aria-label') ?? b.textContent)?.trim() === name,
  )
it('offers the existing take before a billable action, reuses it as an undoable edit and leaves the revision untouched', async () => {
  expect(button('确认调用 1 次')).toBeUndefined()
  await act(async () => button('沿用录音，不调用模型')!.click())
  expect(close).toHaveBeenCalledOnce()
  expect(approve).not.toHaveBeenCalled()
  expect(store.getState().doc.clips[0].script!.lines[0].voice?.asset_id).toBe(
    audio.id,
  )
  expect(isDirty(store.getState())).toBe(true)
  await act(async () => store.getState().undo())
  expect(isDirty(store.getState())).toBe(false)
})
it('requires a conscious repeat decision, including after returning from the alternative', async () => {
  const fresh = () => button('新配音 · 核对费用')!
  const submit = () => button('确认调用 1 次')!
  const acknowledge = () =>
    document.querySelector<HTMLButtonElement>('dialog button[role="checkbox"]')!
  await act(async () => fresh().click())
  expect(submit().disabled).toBe(true)
  await act(async () => acknowledge().click())
  expect(submit().disabled).toBe(false)
  await act(async () => button('试听已有录音')!.click())
  await act(async () => fresh().click())
  expect(submit().disabled).toBe(true)
  await act(async () => acknowledge().click())
  await act(async () => submit().click())
  expect(approve).toHaveBeenCalledExactlyOnceWith(1, true)
  expect(isDirty(store.getState())).toBe(false)
})

it('limits a paid batch, retains unknown rates, and generates escaped local caption times', () => {
  const unit = {
    target_id: newId(),
    clip_id: newId(),
    scene_id: null,
    samples: 10,
    cached: false,
    estimate_micros: 4,
    state: 'pending' as const,
  }
  const steps = [
    { ...unit, state: 'uncertain' as const },
    { ...unit, estimate_micros: null },
    ...Array.from({ length: 10 }, () => unit),
  ]
  const batch = makeBatch({ model: 'voice', proof: '1'.repeat(64), steps }, 32)
  expect(batch).toMatchObject({ first: 1, count: 8, cost: null, later: 3 })
  const [a, b] = grouped.clips
  const cue = {
    start: 9600,
    end: 134400,
    text: 'Sea <sky> & sail',
    speaker: '',
    subtitle: true,
    id: newId(),
    voice: null,
  }
  const clip = { ...b, script: { ...b.script!, lines: [cue] } }
  expect(vttFor([a, clip])).toContain(
    '00:00:03.200 --> 00:00:05.800\nSea &lt;sky&gt; &amp; sail',
  )
  expect(vttFor([clip])).toContain('00:00:00.200 --> 00:00:02.800')
  expect(captionFile([a, clip], false)).toBe(
    '1\n00:00:03,200 --> 00:00:05,800\nSea &lt;sky&gt; &amp; sail\n',
  )
  const items = indexCut({ ...grouped, clips: [a, clip] }, library).video
  const all = reviewIndex(items),
    scene = reviewIndex(items.slice(1))
  expect(all.lines[0].from).toBe(153600)
  expect(scene.lines[0].from).toBe(9600)
  expect(scene.lines[0].cue).toBe(cue.id)
  expect(scene.base).toBe(72)
  expect(scene.shots[0].from).toBe(0)
  expect(scene.shots[0].item.clip.id).toBe(b.id)
})

it('keeps the chosen path and formats a single call when switching languages', async () => {
  await act(async () => button('新配音 · 核对费用')!.click())
  try {
    await act(async () => {
      await setProductLanguage('en-US')
    })
    expect(button('Approve 1 call')?.disabled).toBe(true)
    expect(document.querySelector('dialog')?.textContent).toContain(
      '1 model call',
    )
    expect(document.querySelector('dialog')?.textContent).toContain(
      '4 characters',
    )
  } finally {
    await act(async () => {
      await setProductLanguage('zh-CN')
    })
  }
  expect(button('确认调用 1 次')?.disabled).toBe(true)
  expect(approve).not.toHaveBeenCalled()
})

it('checks a selected recording against its own saved text without changing a rewritten line', async () => {
  const change = vi.fn()
  const lookup = vi
    .spyOn(creative, 'revision')
    .mockResolvedValue({ ...snapshot.revision, id: source.origin.revision_id })
  const render = async (line: typeof cue) =>
    act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <MemoryRouter>
            <SessionProvider data={snapshot} caps={caps} space={space}>
              <CueAudio line={line} samples={true} change={change} />
            </SessionProvider>
          </MemoryRouter>
        </QueryClientProvider>,
      ),
    )
  const choose = async (name: string) => {
    const control = [...host.querySelectorAll('button')].find(
      (b) => b.textContent === name,
    )
    expect(control, name).toBeTruthy()
    await act(async () => control!.click())
  }
  const rewritten = { ...cue, text: 'Return', end: 9600 }
  await render(rewritten)
  expect(lookup).not.toHaveBeenCalled()
  vi.useFakeTimers()
  try {
    await choose('本句录音 · 1')
    await act(async () => {
      await vi.runOnlyPendingTimersAsync()
    })
  } finally {
    vi.useRealTimers()
  }
  expect(lookup).toHaveBeenCalledExactlyOnceWith(
    space.pid,
    source.origin.revision_id,
    expect.any(AbortSignal),
  )
  expect(host.querySelector('output')?.textContent).toContain('Wind')
  expect(host.querySelector('output')?.textContent).toContain(
    '台词或说话人不同',
  )
  expect(host.querySelector('input[type=range]')?.getAttribute('max')).toBe(
    '9600',
  )
  await render({ ...cue, speaker: 'Pilot' })
  expect(host.querySelector('output')?.textContent).toContain(
    '台词或说话人不同',
  )
  await render({ ...cue, end: 9600 })
  expect(host.querySelector('output')?.textContent).toContain(
    '原文和说话人一致',
  )
  expect(change).not.toHaveBeenCalled()
  await choose('附加录音')
  expect(change).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      voice: expect.objectContaining({ asset_id: source.id, samples: 9600 }),
    }),
  )
  expect(lookup).toHaveBeenCalledOnce()
  expect(approve).not.toHaveBeenCalled()
})

it('matches zero-padded, compact and spaced shot numbers independently of recording IDs', () => {
  const other = {
    ...source,
    id: '000105',
    origin: { ...source.origin, source_id: newId() },
  }
  const options = sourceOptions([source, other], doc.clips, cue, (key) => key)
  const [first, second] = buildSearchGroups(options).flatMap((g) => g.items)
  for (const q of ['1', '01', '第1镜', '第 01 镜', 'shot 1', '#01', '1镜']) {
    expect(first.matchQuery?.(q), q).toBe(true)
    expect(second.matchQuery?.(q), q).toBe(false)
  }
  expect(first.matchQuery?.('11')).toBe(false)
  expect(first.matchQuery?.('nova')).toBeUndefined()
})

it('keeps uploads and other lines out of this line’s takes', () => {
  const other = {
    ...source,
    id: newId(),
    origin: { ...source.origin, source_id: newId() },
  }
  const upload = {
    ...source,
    id: newId(),
    origin: { ...source.origin, kind: 'upload' as const },
  }
  expect(recordingsFor(cue, [other, upload, source])).toEqual([source])
})

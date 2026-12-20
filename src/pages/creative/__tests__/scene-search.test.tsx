import { act, useLayoutEffect } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { describe, it, expect, vi } from 'vitest'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import { SceneIndex } from '../scene-index'
import { OverviewButton } from '../scene-overview'
import { SessionProvider, useSession } from '../session'
import { isDirty, type DeskStore } from '../desk'
import { renderToStaticMarkup } from 'react-dom/server'
import { groupShots, mergeBefore, sceneTree } from '../scene-tree'
import { changeLine, createLine } from '../scene-edits'
import { indexCut } from '../timeline'
import { sceneHit, MatchText, shotNumber } from '../scene-search'
import { documentA, library, caps, space, data } from './studio-fixtures'

const grouped = groupShots(documentA, 'Episode')
const makeTree = (doc: typeof grouped) => sceneTree(doc, indexCut(doc, library))
const both = mergeBefore(grouped, makeTree(grouped).blocks[1])
const [a, b] = both.clips
const cue = {
  ...createLine(b, 4, 'Wind over the water. ⛵ <HARBOR>', 'Captain'),
  start: 9600,
}
const edited = changeLine(
  changeLine(both, a.id, createLine(a, 0, 'Intro')),
  b.id,
  cue,
)
const block = makeTree(edited).blocks[0]
describe('Direct navigation within a multi-shot scene', () => {
  it('lands on the frame containing the matching line, even when it is not the first clip', () => {
    for (const word of ['harbor', 'captain']) {
      const hit = sceneHit(block, word)!
      expect(hit.item.clip.id).toBe(b.id)
      expect(hit.frame).toBe(a.frames + 4)
      expect(hit.line?.id).toBe(cue.id)
      const html = renderToStaticMarkup(<MatchText hit={hit} />)
      expect(html.toLowerCase()).toContain(
        '<mark class="cs-hit">' + word + '</mark>',
      )
      expect(html).not.toContain('<HARBOR>')
      if (word === 'harbor') expect(html).toContain('⛵ &lt;')
    }
    expect(sceneHit(block, 'missing')).toBeUndefined()
    expect(sceneHit(block, 'episode')?.frame).toBe(0)
  })
  it('uses the same one-based global ordinal with English, Chinese and full-width input', () => {
    for (const text of ['02', '＃２', '第 2 镜', 'Shot ２', '2镜']) {
      expect(shotNumber(text)).toBe(2)
      expect(sceneHit(block, text)).toMatchObject({
        item: { clip: { id: b.id } },
        frame: a.frames,
      })
    }
    expect(shotNumber('Shot 1B')).toBeUndefined()
    expect(sceneHit(block, '#20')).toBeUndefined()
    expect(sceneHit(block, '#0')).toBeUndefined()
  })
})

it('uses Enter only for a settled result, without committing IME input or dropping a selection', async () => {
  const { render, cleanup } = createReactHarness()
  const client = new QueryClient()
  const dialog = stubNativeDialog()
  const snapshot = { ...data, revision: { ...data.revision, document: edited } }
  const tree = makeTree(edited)
  let desk!: DeskStore
  function Search() {
    const { store } = useSession()
    useLayoutEffect(() => {
      desk = store
    }, [store])
    return (
      <>
        <SceneIndex compact={false} tree={tree} />
        <OverviewButton block={tree.blocks[0]} tree={tree} />
      </>
    )
  }
  const input = (root: string) =>
    document.querySelector<HTMLInputElement>(root + ' input[type=search]')!
  const find = (el: HTMLInputElement, value: string) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )!.set!.call(el, value)
      el.dispatchEvent(new Event('input', { bubbles: true }))
    })
  const enter = (el: HTMLInputElement, isComposing = false) =>
    act(async () => {
      el.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Enter',
          isComposing,
          cancelable: true,
          bubbles: true,
        }),
      )
    })
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  try {
    await render(
      <QueryClientProvider client={client}>
        <SessionProvider
          space={space}
          caps={{ ...caps, production: true }}
          data={snapshot}
        >
          <Search />
        </SessionProvider>
      </QueryClientProvider>,
    )
    const nav = input('nav')
    await find(nav, 'HARBOR')
    expect(document.querySelector('nav mark')?.textContent).toBe('HARBOR')
    await enter(nav, true)
    expect(desk.getState().frame).toBe(0)
    await enter(nav)
    expect(desk.getState()).toMatchObject({
      frame: a.frames + 4,
      sceneLine: cue.id,
      focus: b.id,
      scenePane: 'sceneLines',
    })
    await act(async () =>
      document
        .querySelector<HTMLButtonElement>('.cs-overview-trigger')!
        .click(),
    )
    const field = input('dialog')
    const card = document.querySelector('dialog article')
    await find(field, '＃１')
    expect(document.querySelector('dialog article')).toBe(card)
    const pick = document.querySelector<HTMLButtonElement>(
      'dialog [role=checkbox]',
    )!
    await act(async () => pick.click())
    await enter(field)
    expect(desk.getState().focus).toBe(b.id)
    expect(pick.getAttribute('aria-checked')).toBe('true')
    await act(async () => pick.click())
    await enter(field)
    expect(desk.getState()).toMatchObject({
      frame: 0,
      focus: a.id,
      sceneLine: null,
      scenePane: 'sceneShots',
    })
    expect(isDirty(desk.getState())).toBe(false)
  } finally {
    await cleanup()
    dialog.restore()
    client.clear()
    vi.unstubAllGlobals()
  }
})

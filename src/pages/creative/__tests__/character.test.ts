import { describe, expect, it } from 'vitest'
import { newId } from '@/api/creative'
import { cutSchema, type Asset } from '@/api/creative-document'
import { characterKit, characterCut, parts, poseNames, rig } from '../character'
import { poseChange } from '../character-motion'
import { createDesk, libraryOf } from '../desk'
import { describePlacement } from '../placement-description'
import { newLayer, validateEdit } from '../edit-policy'
import { blank, rev, picture } from './studio-fixtures'

const size: [number, number] = [1280, 720]
function fixture() {
  const items: Asset[] = [...parts, ...poseNames].map((piece, i) => ({
    ...picture,
    id: newId(),
    name: piece,
    origin: {
      kind: 'sample',
      kit: 'lan/1',
      piece,
      socket: piece === 'hand' ? [1000, 500] : undefined,
      pose: poseNames.some((k) => k === piece)
        ? parts
            .filter((id) => id !== (piece === 'return' ? 'profile' : 'gaze'))
            .map((id) => ({
              id,
              x: i * 10,
              y: 200,
              width: 180,
              height: 160,
              pivot: { x: 0, y: 500, angle: 0 },
            }))
        : undefined,
    },
  }))
  const library = libraryOf(items)
  const kit = characterKit(items)!
  const doc = characterCut(blank, kit, (k) => k, 'summon', true)
  return { doc, kit, library, items }
}
describe('Lan layered project', () => {
  it('pins three continuous scenes without mixing editable pieces into timeline takes', () => {
    const { doc, kit, library } = fixture()
    expect(cutSchema.parse(doc)).toEqual(doc)
    validateEdit(blank, doc, library)
    expect(doc.clips.map((c) => c.frames)).toEqual([72, 72, 72])
    expect(doc.shots.map((s) => s.takes[0].asset_id)).toEqual(
      poseNames.map((k) => kit.get(k)!.id),
    )
    expect(doc.board.layers).toHaveLength(8)
    expect(new Set(doc.clips.map((c) => c.script?.scene_id)).size).toBe(3)
    expect(doc.clips.every((c) => c.script?.pins.length === 3)).toBe(true)
    expect(doc.clips[2].script!.pins).toEqual(doc.clips[0].script!.pins)
  })
  it('swaps one head in place, preserving hidden layers, custom overlays and the saved cut', () => {
    const { doc, kit, library } = fixture()
    const head = doc.board.layers[5]
    head.visible = false
    const extra = newLayer('rect', { locked: true })
    doc.board.layers.push(extra)
    const { options } = rig(doc.board, library)!
    expect(options[0].active).toBe(true)
    const next = options[2].apply(doc)
    validateEdit(doc, next, library)
    expect(next.clips).toBe(doc.clips)
    expect(next.board.layers.at(-1)).toBe(extra)
    expect(next.board.layers[5]).toMatchObject({
      id: head.id,
      visible: false,
      asset_id: kit.get('gaze')!.id,
    })
    expect(rig(next.board, library)!.options[2].active).toBe(true)
    head.locked = true
    expect(rig(doc.board, library)!.options[2].locked).toBe(true)
    expect(() => validateEdit(doc, next, library)).toThrow('placement_locked')
  })
  it('drops preset controls on ambiguous parts, incomplete kits or mismatched formats', () => {
    const { doc, items, library } = fixture()
    expect(characterKit([...items, items[0]])).toBeUndefined()
    expect(characterKit(items.slice(1))).toBeUndefined()
    expect(rig({ ...doc.board, format: 'square' }, library)).toBeUndefined()
    doc.board.layers.push({ ...doc.board.layers[0], id: newId() })
    expect(rig(doc.board, library)).toBeUndefined()
    items.at(-1)!.origin.pose![0].id = 'hand'
    expect(characterKit(items)).toBeUndefined()
  })
  it('keeps a floating prop registered through ninety single-degree changes and one undo', () => {
    const { doc, library } = fixture()
    const { getState } = createDesk(
      { ...rev, document: doc },
      () => library,
      'board',
    )
    const hand = doc.board.layers[3]
    for (let angle = 1; angle <= 90; angle++) {
      expect(
        poseChange(
          getState(),
          library,
          size,
          hand.id,
          { pivot: { ...hand.pivot!, angle } },
          'rotate',
        ),
      ).toBe(true)
    }
    expect(getState().past.length).toBe(1)
    for (const n of [6, 7])
      expect(getState().doc.board.layers[n]).toMatchObject({
        x: doc.board.layers[n].x - 180,
        y: 520,
      })
    getState().undo()
    expect(getState().doc).toEqual(doc)
  })
  it('cannot move a locked child or push it beyond bounds, but can be detached', () => {
    const { doc, library } = fixture()
    const hand = doc.board.layers[3]
    doc.board.layers[7].locked = true
    const { getState, setState } = createDesk(
      { ...rev, document: doc },
      () => library,
      'board',
    )
    expect(poseChange(getState(), library, size, hand.id, { x: 280 })).toBe(
      false,
    )
    expect(getState().doc).toBe(doc)
    expect(getState().failure).toBe('placement_locked')
    setState({ linkParts: false })
    expect(poseChange(getState(), library, size, hand.id, { x: 280 })).toBe(
      true,
    )
    expect(getState().doc.board.layers[7]).toBe(doc.board.layers[7])
    const second = fixture()
    second.doc.board.layers[6].x = 999
    const store = createDesk(
      { ...rev, document: second.doc },
      () => second.library,
      'board',
    )
    expect(
      poseChange(
        store.getState(),
        second.library,
        size,
        second.doc.board.layers[3].id,
        { x: 900 },
      ),
    ).toBe(false)
    expect(store.getState().failure).toBe('lan_bounds')
  })
})
it('explains same-asset rotation instead of repeating a name', () => {
  const { doc, library } = fixture()
  const hand = doc.board.layers[3]
  const after = structuredClone(doc)
  after.board.layers[3].pivot!.angle = -35
  const info = describePlacement(
    {
      id: hand.id,
      track: 'board',
      change: 'changed',
      before: hand.asset_id,
      after: hand.asset_id,
      start: null,
      frames: null,
      uses: 1,
    },
    library,
    (k) => k,
    doc,
    after,
  )
  expect(info).toBe('hand · 0° → -35°')
})

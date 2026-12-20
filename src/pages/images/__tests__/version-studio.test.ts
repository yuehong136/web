import { describe, expect, it } from 'vitest'
import type { LayerOutput, LayerText } from '@/api/image-artworks'
import type { ImageBatch } from '@/api/image-generations'
import { createSubmissionKeys, initialDraft } from '@/pages/images/draft'
import {
  begin,
  editHistory,
  identity,
  respectsLocks,
} from '@/pages/images/layer-history'
import {
  sourceOf,
  updatedBinding,
  versionContext,
} from '@/pages/images/version-binding'

const first = '1'.repeat(32),
  second = '2'.repeat(32),
  work = 'a'.repeat(32)
const parent = { artwork_id: work, version_id: 'b'.repeat(32), file_id: second }
const reference = 'c'.repeat(32)
const draft = { ...initialDraft(null, []), image_ids: [second, first] }
describe('version association is explicit and order-sensitive', () => {
  it('selects only the chosen complete candidate and never promotes a layer crop or pending result', () => {
    const batch = {
      params: {},
      images: [{ id: first }, { id: second }],
      artwork: {
        id: work,
        link_state: 'ready',
        version_ids: [reference, parent.version_id],
      },
    } as ImageBatch
    expect(sourceOf(batch, 1)).toEqual(parent)
    const partial = {
      ...batch,
      artwork: {
        ...batch.artwork!,
        version_ids: [null, parent.version_id],
        removed_indexes: [0],
      },
    }
    expect(sourceOf(partial, 0)).toBeUndefined()
    expect(sourceOf(partial, 1)).toEqual(parent)
    expect(
      sourceOf({ ...batch, params: { layer_decomposition: true } }, 0),
    ).toBeUndefined()
    expect(
      sourceOf(
        { ...batch, artwork: { ...batch.artwork!, link_state: 'pending' } },
        1,
      ),
    ).toBeUndefined()
    expect(sourceOf(batch, 2)).toBeUndefined()
  })
  it('only the explicit base continues a branch, and reordering never assigns a different parent', () => {
    const binding = { parent, references: { [first]: reference } }
    expect(versionContext(binding, draft)).toEqual({
      schema_version: 1,
      artwork_id: work,
      parent_version_id: parent.version_id,
      operation: 'edit',
      inputs: [
        { role: 'base', file_id: second, version_id: parent.version_id },
        { role: 'reference', file_id: first, version_id: reference },
      ],
    })
    const reversed = [first, second]
    const next = updatedBinding(binding, reversed)
    expect(
      versionContext(next, { ...draft, image_ids: reversed }),
    ).toMatchObject({
      operation: 'generate',
      artwork_id: null,
      parent_version_id: null,
      inputs: [
        { role: 'reference', file_id: first, version_id: reference },
        { role: 'reference', file_id: second, version_id: parent.version_id },
      ],
    })
    expect(updatedBinding(next, []).references).toEqual({})
    expect(
      versionContext({ root: work }, { ...draft, image_ids: [] }),
    ).toMatchObject({
      operation: 'generate',
      artwork_id: work,
      parent_version_id: null,
    })
  })
  it('keeps the selected parent for masks and splits, and retry IDs cannot move between branches', () => {
    const mask = versionContext({ parent }, { ...draft, mask_file_id: first })
    const split = versionContext(
      { parent },
      { ...draft, image_ids: [second], params: { layer_decomposition: true } },
    )
    expect(mask).toMatchObject({
      operation: 'mask',
      parent_version_id: parent.version_id,
    })
    expect(split).toMatchObject({
      operation: 'split',
      parent_version_id: parent.version_id,
    })
    const keys = createSubmissionKeys()
    const body = {
      ...draft,
      artwork_context: versionContext({ parent }, draft),
    }
    const id = keys.request(body).request_id
    expect(keys.request(structuredClone(body)).request_id).toBe(id)
    expect(
      keys.request({ ...body, artwork_context: versionContext({}, draft) })
        .request_id,
    ).not.toBe(id)
  })
})

const output: LayerOutput = {
  kind: 'layers',
  canvas: { width: 320, height: 320, color_space: 'srgb', unit: 'px' },
  layers: [2, 0, 1].map((i) => ({
    layer_id: 'layer' + i,
    source_file_id: 'file' + i,
    source_width: 320,
    source_height: 320,
    bounds: [0, 0, 320, 320],
    visible: true,
    opacity: 1,
    z_index: i,
    mode: 'raster',
    transform: identity,
  })),
}
const id = 'layer1'
describe('non-destructive layer editing', () => {
  it('does not allow a sort, reset or history operation to change a locked layer', () => {
    const start = begin(output)
    const moved = editHistory(start, { type: 'place', id: 'layer2', over: id })
    const hidden = editHistory(start, { type: 'visibility', id })
    expect(respectsLocks(start.current, moved.current, [id])).toBe(false)
    expect(respectsLocks(hidden.current, start.current, [id])).toBe(false)
    expect(respectsLocks(hidden.current, start.current, ['layer2'])).toBe(true)
  })
  it('moves across multiple layers in one undo step while preserving sparse depths and the locked base', () => {
    const layout = {
      ...output,
      layers: [0, 4, 9, 22].map((z_index) => ({
        ...output.layers[0],
        layer_id: 'l' + z_index,
        z_index,
      })),
    }
    const start = begin(layout)
    const move = editHistory(start, { type: 'place', id: 'l22', over: 'l4' })
    expect(move.current.layers.map((l) => [l.layer_id, l.z_index])).toEqual([
      ['l0', 0],
      ['l22', 4],
      ['l4', 9],
      ['l9', 22],
    ])
    expect(editHistory(move, { type: 'undo' }).current).toEqual(layout)
    expect(editHistory(move, { type: 'place', id: 'l22', over: 'l0' })).toBe(
      move,
    )
    expect(editHistory(move, { type: 'place', id: 'l0', over: 'l4' })).toBe(
      move,
    )
    expect(editHistory(move, { type: 'place', id: 'l9', over: 'gone' })).toBe(
      move,
    )
    expect(
      editHistory(move, { type: 'place', id: 'l22', over: 'l9' }).current,
    ).toEqual(layout)
  })

  it('groups one slider sweep, branches from undo, and never mutates the version returned by the server', () => {
    const init = begin(output)
    let h = editHistory(init, { type: 'opacity', id, opacity: 0.85 }, id)
    h = editHistory(h, { type: 'opacity', id, opacity: 0.4 }, id)
    h = editHistory(h, { type: 'commit' })
    expect(h.past).toHaveLength(1)
    const before = editHistory(h, { type: 'undo' })
    expect(before.current).toEqual(init.current)
    expect(editHistory(before, { type: 'redo' }).current).toEqual(h.current)
    const alternative = editHistory(before, {
      type: 'step',
      id,
      dx: -1,
      dy: 10,
    })
    expect(alternative.future).toHaveLength(0)
    expect(alternative.current.layers[1].transform).toMatchObject({
      dx: -1,
      dy: 10,
    })
    expect(output.layers.map((l) => l.z_index)).toEqual([2, 0, 1])
    expect(
      output.layers.every((l) => l.opacity === 1 && l.transform === identity),
    ).toBe(true)
  })
  it('preserves source identity and background bounds when stacking or replacing text', () => {
    const init = begin(output)
    const swapped = editHistory(init, { type: 'depth', id, direction: 1 })
    expect(swapped.current.layers.map((l) => [l.layer_id, l.z_index])).toEqual([
      ['layer0', 0],
      ['layer2', 1],
      ['layer1', 2],
    ])
    expect(editHistory(init, { type: 'depth', id, direction: -1 })).toBe(init)
    expect(
      editHistory(init, { type: 'step', id: 'layer0', dx: 10, dy: 0 }),
    ).toBe(init)
    const hidden = editHistory(init, { type: 'visibility', id: 'layer0' })
    expect(hidden.current.layers[0].visible).toBe(false)
    const text: LayerText = {
      value: 'A',
      font_key: 'family',
      color: '#000000',
      align: 'left',
      size_px: 24,
      line_height_px: 28,
    }
    const caption = editHistory(swapped, { type: 'text', id, text })
    expect(caption.current.layers[2]).toMatchObject({
      mode: 'text',
      text,
      source_file_id: 'file1',
    })
    expect(editHistory(caption, { type: 'text', id }).current).toEqual(
      swapped.current,
    )
    expect(editHistory(caption, { type: 'reset', output }).current).toEqual(
      init.current,
    )
  })
  it('bounds history and clamps the same numeric ranges as the server', () => {
    let state = begin(output)
    for (let i = 0; i < 100; i++)
      state = editHistory(state, { type: 'step', id, dx: 1, dy: 0 })
    const move = editHistory(state, {
      type: 'move',
      id,
      transform: {
        dx: 45000,
        dy: -60000,
        scale_x: -1,
        scale_y: 125,
        rotate_deg: 181,
      },
    })
    expect(move.past).toHaveLength(80)
    expect(move.current.layers[1].transform).toEqual({
      dx: 32768,
      dy: -32768,
      scale_x: 0.01,
      scale_y: 16,
      rotate_deg: 180,
    })
  })
})

import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it } from 'vitest'
import { useChunkEditForm } from '../hooks/use-chunk-edit-form'
import { useChunkAddForm } from '../hooks/use-chunk-add-form'

it('keeps keyword-only tags and skips unrelated edits but rejects bad draft scores', async () => {
  const root = createRoot(document.createElement('div'))
  let edit!: ReturnType<typeof useChunkEditForm>
  let add!: ReturnType<typeof useChunkAddForm>
  function Harness({ keyId }: { keyId: string }) {
    edit = useChunkEditForm(keyId)
    add = useChunkAddForm(keyId)
    return null
  }
  try {
    await act(async () => root.render(<Harness keyId="doc" />))
    await act(async () =>
      edit.startEdit({
        chunk_id: 'id',
        doc_id: 'doc',
        docnm_kwd: 'title',
        content_with_weight: 'chunk',
        important_kwd: [],
        question_kwd: [],
        tag_kwd: ['legacy', 'plain'],
        tag_feas: { legacy: 0 },
        img_id: '',
        available_int: 1,
        positions: [],
      }),
    )
    expect(await edit.toPayloadAsync()).not.toHaveProperty('tag_feas')
    for (const weight of ['0', '-1', '', 'NaN', '1e999']) {
      await act(async () => edit.fields.change([{ name: 'Mars', weight }]))
      expect(edit.canSubmit).toBe(false)
      expect(await edit.toPayloadAsync()).toBeNull()
    }
    await act(async () =>
      edit.fields.change([
        { name: 'Mars', weight: '1' },
        { name: ' Mars ', weight: '2' },
      ]),
    )
    expect(edit.canSubmit).toBe(false)
    await act(async () =>
      edit.fields.change([{ name: ' Mars ', weight: '0.5' }]),
    )
    expect(await edit.toPayloadAsync()).toMatchObject({
      tag_feas: { Mars: 0.5 },
      tag_kwd: ['plain', 'Mars'],
    })
    await act(async () => edit.fields.change([]))
    expect(await edit.toPayloadAsync()).toMatchObject({
      tag_feas: {},
      tag_kwd: ['plain'],
    })
    await act(async () => {
      add.setContent('chunk')
      add.fields.change([{ name: '', weight: '1' }])
    })
    expect(add.canSubmit).toBe(false)
    await act(async () => add.fields.change([{ name: 'Mercury', weight: '1' }]))
    expect(add.canSubmit).toBe(true)
    expect(await add.toPayloadAsync()).toMatchObject({
      tag_feas: { Mercury: 1 },
      tag_kwd: ['Mercury'],
    })
    await act(async () => root.render(<Harness keyId="other" />))
    expect(add.fields.rows).toEqual([])
    expect(edit.fields.rows).toEqual([])
  } finally {
    await act(async () => root.unmount())
  }
})

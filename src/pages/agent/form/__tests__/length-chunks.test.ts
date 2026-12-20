import assert from 'node:assert/strict'
import test from 'node:test'
import {
  normalizeTokenChunkerFormForStore as read,
  serializeTokenChunkerFormForDsl as save,
} from '../token-chunker/utils'

test('character windows retain absolute overlap and independent cleanup settings', () => {
  const form = read({
    delimiter_mode: 'length',
    chunk_size: 34,
    overlap: 8,
    drop_empty: true,
    drop_duplicates: true,
    chunk_token_size: 512,
    overlapped_percent: 20,
    delimiters: ['\n'],
    children_delimiters: ['##'],
  })
  const dsl = save(form)
  assert.equal(dsl.delimiter_mode, 'length')
  assert.equal(dsl.chunk_size, 34)
  assert.equal(dsl.overlap, 8)
  assert.equal(dsl.overlapped_percent, 0)
  assert.equal(dsl.chunk_token_size, 512)
  assert.equal(dsl.drop_empty, true)
  assert.equal(dsl.drop_duplicates, true)
  assert.deepEqual(dsl.children_delimiters, ['##'])
  assert.deepEqual(dsl.delimiters, [])
  assert.deepEqual(save(read(dsl)), dsl)
})

test('invalid windows fall back safely, overlap cannot consume the whole window', () => {
  assert.equal(
    save({ delimiter_mode: 'length', chunk_size: 0 }).chunk_size,
    256,
  )
  assert.equal(
    save({ delimiter_mode: 'length', chunk_size: 3.5, overlap: 4 }).overlap,
    2,
  )
  assert.equal(save({ delimiter_mode: 'length', overlap: -1 }).overlap, 0)
  assert.equal(save({ delimiter_mode: 'length' }).drop_duplicates, false)
  assert.equal(save({ delimiter_mode: 'length' }).drop_empty, false)
})

test('leaving character mode clears window settings without changing token overlap', () => {
  const form = read({
    delimiter_mode: 'length',
    chunk_size: 120,
    overlap: 21,
    drop_duplicates: true,
    overlapped_percent: 20,
  })
  const token = save({ ...form, delimiter_mode: 'token_size' })
  assert.equal('overlap' in token, false)
  assert.equal('chunk_size' in token, false)
  assert.equal(token.overlapped_percent, 0.2)
  assert.equal(token.drop_duplicates, true)
  const one = save({ ...form, delimiter_mode: 'one' })
  assert.equal('drop_duplicates' in one, false)
  assert.equal(one.delimiter_mode, 'one')
})

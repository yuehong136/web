import { strict as assert } from 'node:assert'
import test from 'node:test'
import { docIdsPayload, readDocIds } from '../document-scope'

test('a stored question without usable documents is not limited', () => {
  for (const value of [undefined, null, 'main', [], [''], [' ', 3, null]])
    assert.equal(readDocIds(value), undefined)
  assert.deepEqual(readDocIds(['main', '', 7, 'second']), ['main', 'second'])
})

test('an empty choice is left out, because the service reads it as nothing to search', () => {
  assert.deepEqual(docIdsPayload(undefined), {})
  assert.deepEqual(docIdsPayload([]), {})
  assert.deepEqual(docIdsPayload(['main']), { doc_ids: ['main'] })
})

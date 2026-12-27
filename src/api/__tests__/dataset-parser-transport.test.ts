import assert from 'node:assert/strict'
import test from 'node:test'
import { apiClient } from '../client'
import { knowledgeAPI } from '../knowledge'
import {
  normalizeDatasetDocument,
  type DatasetDocumentDTO,
} from '../knowledge-rest'

test('dataset selection uses one parser authority for each backend', async (t) => {
  const api = knowledgeAPI.knowledgeBase
  const bodies: unknown[] = []
  const pipeline_id = '1'.repeat(32)
  for (const method of ['post', 'put'] as const) {
    t.mock.method(apiClient, method, async (_url: string, data: unknown) => {
      bodies.push(data)
      return { id: 'kb', name: 'test', parser_id: 'book' }
    })
  }
  const builtin = { name: 'test', parser_id: 'book' }
  const canvas = { ...builtin, pipeline_id, language: 'English' }
  await api.create(canvas, 'go')
  const saved = await api.update(
    { ...builtin, kb_id: 'kb', pipeline_id: '' },
    'go',
  )
  assert.equal(saved.parser_id, 'book')
  await assert.rejects(
    api.update({ name: 'test', kb_id: 'kb', pipeline_id: '' }, 'go'),
    /parser/i,
  )
  await api.update(
    { kb_id: 'kb', name: 'test', description: 'unchanged' },
    'go',
  )
  await api.create(canvas)
  await api.update({ ...builtin, kb_id: 'kb', pipeline_id: '' })
  assert.deepEqual(bodies, [
    { name: 'test', parse_type: 2, pipeline_id, ext: { language: 'English' } },
    { ...builtin, parse_type: 1 },
    { name: 'test', description: 'unchanged' },
    {
      name: 'test',
      chunk_method: 'book',
      ext: { pipeline_id, language: 'English' },
    },
    { name: 'test', chunk_method: 'book', ext: { pipeline_id: '' } },
  ])
  for (const parser_id of ['qa', '']) {
    const doc = normalizeDatasetDocument({
      parser_id,
      dataset_id: 'kb',
      run: 'DONE',
      pipeline_id: parser_id ? '' : pipeline_id,
    } as DatasetDocumentDTO)
    assert.equal(doc.parser_id, parser_id)
    assert.equal(doc.run, '3')
  }
})

import assert from 'node:assert/strict'
import test from 'node:test'
import { apiClient } from '../client'
import type { DatasetDTO } from '../../types/api'
import { knowledgeAPI, normalizeDataset } from '../knowledge'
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
    { name: 'test', parse_type: 2, pipeline_id, language: 'English' },
    { ...builtin, parse_type: 1 },
    { name: 'test', description: 'unchanged' },
    { name: 'test', parse_type: 2, pipeline_id, language: 'English' },
    { name: 'test', chunk_method: 'book', pipeline_id: '' },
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

test('creation only accepts presentation fields supported by the runtime', async (t) => {
  const api = knowledgeAPI.knowledgeBase
  const bodies: unknown[] = []
  t.mock.method(apiClient, 'post', async (_url: string, data: unknown) => {
    bodies.push(data)
    return { id: 'kb', name: 'test (1)' }
  })
  const input = { name: 'test', parser_id: 'book', language: 'Chinese' }
  const extra = {
    description: 'Manual',
    avatar: 'logo',
  }
  for (const [key, value] of Object.entries(extra)) {
    await assert.rejects(api.create({ ...input, [key]: value }, 'go'), {
      code: 'INVALID_CREATE_FIELDS',
    })
  }
  assert.deepEqual(await api.create(input, 'go'), {
    kb_id: 'kb',
    name: 'test (1)',
  })
  await api.create({ ...input, ...extra }, 'python')
  assert.deepEqual(bodies, [
    { ...input, parse_type: 1 },
    { name: input.name, chunk_method: 'book', language: 'Chinese', ...extra },
  ])
})

test('direct dataset fields and opaque pipeline parameters survive both runtimes without extension fallback', async (t) => {
  const api = knowledgeAPI.knowledgeBase
  const bodies: unknown[] = []
  const direct = {
    language: 'English',
    description: '',
    pagerank: 0,
    similarity_threshold: 0,
    vector_similarity_weight: 0,
  }
  const config = {
    raptor: {
      clustering_threshold: 0,
      clustering_ratio: 1,
      max_token: 1024,
      custom: false,
    },
    graphrag: { use_graphrag: false },
    Parser: { pdf: { ext: { private: true } } },
  }
  const stale = {
    ...config,
    ext: { future: true },
    graphrag: { ...config.graphrag, ext: { use_graphrag: true } },
  }
  const data = {
    id: 'kb',
    name: 'test',
    ...direct,
    parser_config: stale,
    ext: { language: 'Chinese', pipeline_id: 'old' },
  }
  const normalized = normalizeDataset(data as unknown as DatasetDTO)
  assert.equal(normalized.language, 'English')
  assert.equal(Object.hasOwn(normalized, 'ext'), false)
  assert.equal(Object.hasOwn(normalized, 'pipeline_id'), false)
  assert.deepEqual(normalized.parser_config, config)
  t.mock.method(apiClient, 'put', async (_url: string, body: unknown) => {
    bodies.push(body)
    return data
  })
  for (const runtime of ['go', 'python'] as const) {
    await api.update({ ...data, kb_id: 'kb' }, runtime)
    assert.deepEqual(bodies.at(-1), {
      name: 'test',
      ...direct,
      parser_config: config,
    })
  }
  assert.deepEqual(stale.raptor, config.raptor)
  for (const runtime of ['go', 'python'] as const) {
    for (const raptor of [
      { threshold: 0.5 },
      { tree_builder: 'psi' },
      { clustering_method: 'ahc' },
      { ext: {} },
      { max_token: '1024' },
      { clustering_ratio: -1 },
      { clustering_threshold: 1.1 },
    ]) {
      await assert.rejects(async () =>
        api.update(
          { ...data, kb_id: 'kb', parser_config: { raptor } },
          runtime,
        ),
      )
    }
  }
  assert.equal(bodies.length, 2)
})

test('a rejected write is never retried with an older dataset payload', async (t) => {
  const request = t.mock.method(apiClient, 'put', async () => {
    throw new Error('invalid parser')
  })
  for (const runtime of ['go', 'python'] as const) {
    await assert.rejects(
      knowledgeAPI.knowledgeBase.update(
        { kb_id: 'kb', name: 'test', pipeline_id: '1'.repeat(32) },
        runtime,
      ),
      /invalid parser/,
    )
  }
  assert.equal(request.mock.callCount(), 2)
})

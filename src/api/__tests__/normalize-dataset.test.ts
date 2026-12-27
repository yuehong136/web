import assert from 'node:assert/strict'
import test from 'node:test'
import { apiClient } from '../client'
import { knowledgeAPI, normalizeDataset } from '../knowledge'
import type { DatasetDTO } from '@/types/api'

// 锁定 RESTful /api/v1/datasets 防腐层：DTO(remap 后字段) → 稳定领域模型 KnowledgeBase。
// 后端 remap_dictionary_keys 重命名的 4 个字段必须被还原，其余字段透传。

test('normalizeDataset maps RESTful field names back to legacy KnowledgeBase shape', () => {
  const dto: DatasetDTO = {
    id: 'kb-1',
    name: 'Docs',
    document_count: 12,
    chunk_count: 340,
    chunk_method: 'qa',
    embedding_model: 'bge-m3',
    token_num: 5000,
    permission: 'team',
    update_time: 123,
  }

  const kb = normalizeDataset(dto)

  // 4 个 remap 字段还原
  assert.equal(kb.doc_num, 12)
  assert.equal(kb.chunk_num, 340)
  assert.equal(kb.parser_id, 'qa')
  assert.equal(kb.embd_id, 'bge-m3')

  // 同名字段透传
  assert.equal(kb.id, 'kb-1')
  assert.equal(kb.name, 'Docs')
  assert.equal(kb.token_num, 5000)
  assert.equal(kb.permission, 'team')
  assert.equal(kb.update_time, 123)
})

test('normalizeDataset applies safe defaults when counts/methods are absent', () => {
  const kb = normalizeDataset({ id: 'kb-2', name: 'Empty' })

  assert.equal(kb.doc_num, 0)
  assert.equal(kb.chunk_num, 0)
  assert.equal(kb.parser_id, 'naive')
  assert.equal(kb.embd_id, '')
})

test('dataset display labels never replace the registered model when saving', async () => {
  const binding = 'a'.repeat(32)
  const dto = {
    id: 'kb',
    name: 'Search',
    embedding_model: 'bge@east@Ollama',
    tenant_embd_id: binding,
  }
  const kb = normalizeDataset(dto)
  assert.equal(kb.embedding_model, dto.embedding_model)
  assert.equal(kb.embd_id, binding)
  assert.notEqual(kb.text_only, true)
  const saved: unknown[] = []
  const original = apiClient.put
  apiClient.put = (async (_endpoint: string, payload: unknown) => {
    saved.push(payload)
    return dto
  }) as typeof apiClient.put
  try {
    for (const backend of ['go', 'python'] as const) {
      const result = await knowledgeAPI.knowledgeBase.update(
        { kb_id: kb.id, name: kb.name, embd_id: kb.embd_id },
        backend,
      )
      assert.equal(result.embd_id, binding)
    }
  } finally {
    apiClient.put = original
  }
  assert.equal(saved.length, 2)
  for (const body of saved) {
    assert.equal((body as { embedding_model: string }).embedding_model, binding)
    assert.ok(!JSON.stringify(body).includes(dto.embedding_model))
  }
  assert.equal(
    normalizeDataset({ ...dto, tenant_embd_id: null }).embd_id,
    dto.embedding_model,
  )
  assert.equal(
    normalizeDataset({ ...dto, embedding_model: '' }).embd_id,
    binding,
  )
})

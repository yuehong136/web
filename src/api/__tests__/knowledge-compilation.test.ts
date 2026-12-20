import assert from 'node:assert/strict'
import test from 'node:test'
import { APIError } from '../client'
import { compilationAPI } from '../knowledge-compilation'
import { knowledgeIndexAPI } from '../knowledge-index'

test('compilation uses the REST dataset, searches explicit text, and encodes article slugs exactly once', async (t) => {
  const calls: { url: URL; init: RequestInit }[] = []
  t.mock.method(
    globalThis,
    'fetch',
    async (input: string, init: RequestInit) => {
      const url = new URL(input)
      calls.push({ url, init })
      return Response.json({ code: 0, data: { items: [], id: 'accepted' } })
    },
  )
  const page = {
    page_type: 'concept',
    slug: 'concept/folder/A & B',
    title: 'New',
  }
  await compilationAPI.search('kb', 'A & B + 1')
  await compilationAPI.article('kb', page)
  await compilationAPI.update('kb', page, 'Updated content')
  await compilationAPI.skill('kb', 'folder/A & B')
  await compilationAPI.structure('kb', 'doc')
  await knowledgeIndexAPI.run('kb', 'artifact')
  await knowledgeIndexAPI.delete('kb', 'skill', { wipe: false, taskId: 'task' })
  assert.deepEqual(
    calls.map(({ url }) => url.pathname),
    [
      '/api/v1/datasets/kb/compilation/search',
      '/api/v1/datasets/kb/artifacts/concept/folder/A%20%26%20B',
      '/api/v1/datasets/kb/artifacts/concept/folder/A%20%26%20B',
      '/api/v1/datasets/kb/skills/folder/A%20%26%20B',
      '/api/v1/datasets/kb/documents/doc/structure/graph',
      '/api/v1/datasets/kb/index',
      '/api/v1/datasets/kb/index',
    ],
  )
  assert.deepEqual(Object.fromEntries(calls[0].url.searchParams), {
    q: 'A & B + 1',
    limit: '10',
  })
  assert.equal(calls[2].init.method, 'PUT')
  assert.deepEqual(JSON.parse(String(calls[2].init.body)), {
    content_md: 'Updated content',
  })
  assert.equal(calls[5].url.searchParams.get('type'), 'artifact')
  assert.deepEqual(Object.fromEntries(calls[6].url.searchParams), {
    type: 'skill',
    wipe: 'false',
    task_id: 'task',
  })
  assert.throws(
    () => compilationAPI.article('kb', { ...page, slug: 'concept/../index' }),
    APIError,
  )
  assert.throws(() => compilationAPI.skill('kb', '../index'), APIError)
  assert.equal(calls.length, 7)
})

test('saved templates preserve model identity and built-in rules. Failed saves reject at HTTP 200', async (t) => {
  const model = 'a'.repeat(32)
  const config = {
    llm_id: model,
    global_rules: 'Keep sources',
    entity: { fields: [] },
  }
  const input = {
    name: ' Atlas ',
    templates: [
      {
        id: 'wiki',
        display_name: 'Wiki',
        name: 'wiki',
        kind: 'artifacts',
        config,
      },
    ],
  }
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(new URL(url).pathname, '/api/v1/compilation_template_groups')
    assert.equal(init.method, 'POST')
    assert.deepEqual(JSON.parse(String(init.body)), {
      name: 'Atlas',
      description: '',
      templates: [{ name: 'Wiki', description: '', kind: 'artifacts', config }],
    })
    return Response.json({ code: 102, message: 'Rejected', data: false })
  })
  await assert.rejects(compilationAPI.saveGroup(input), APIError)
})

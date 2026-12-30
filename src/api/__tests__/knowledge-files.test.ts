import assert from 'node:assert/strict'
import test from 'node:test'
import { APIError } from '../client'
import { knowledgeFiles } from '../knowledge-files'

test('file browsing follows parent identity, excludes skill folders and keeps distinct namesakes', async (t) => {
  const row = {
    parent_id: 'parent',
    type: 'folder',
    name: 'Folder',
    kbs_info: [],
  }
  const files = [
    { ...row, id: 'one' },
    { ...row, id: 'one', name: 'Moved' },
    { ...row, id: 'two' },
    { ...row, id: 'protected', name: 'sKiLlS' },
    { ...row, id: 'private', source_type: 'python_skill_space_core' },
    { ...row, id: 'parent' },
    { ...row, id: 'other', parent_id: 'unrelated' },
    {
      ...row,
      id: 'pdf',
      type: 'pdf',
      kbs_info: [{ kb_id: 'linked', document_id: 'child' }],
    },
  ]
  t.mock.method(globalThis, 'fetch', async (input: string) => {
    const url = new URL(input)
    assert.equal(url.pathname, '/api/v1/files')
    assert.equal(url.searchParams.get('parent_id'), 'parent')
    assert.equal(url.searchParams.get('page'), '3')
    return Response.json({
      code: 0,
      data: { parent_folder: { id: 'root' }, total: 48, files },
    })
  })
  const list = await knowledgeFiles.list('parent', 3)
  assert.equal(list.total, 48)
  assert.deepEqual(
    list.entries.map((file) => file.id),
    ['one', 'two', 'pdf'],
  )
  assert.deepEqual(list.entries.at(-1)?.kbs_info, [
    { kb_id: 'linked', document_id: 'child' },
  ])
})

test('moving and linking keep existing links and reject incomplete responses and business errors', async (t) => {
  const responses = [
    { code: 0, data: true },
    { retcode: 0, data: true },
    { retcode: 102, data: true },
    { code: 0, data: false },
    { data: true },
  ]
  t.mock.method(
    globalThis,
    'fetch',
    async (input: string, init: RequestInit) => {
      const url = new URL(input)
      assert.equal(init.method, 'POST')
      if (url.pathname === '/api/v1/files/move') {
        assert.deepEqual(JSON.parse(String(init.body)), {
          src_file_ids: ['doc'],
          dest_file_id: 'folder',
        })
      } else {
        assert.equal(url.pathname, '/api/v1/files/link-to-datasets')
        assert.equal(url.searchParams.get('mode'), 'add')
        assert.deepEqual(JSON.parse(String(init.body)), {
          file_ids: ['a', 'b'],
          kb_ids: ['kb'],
        })
      }
      return Response.json(responses.shift())
    },
  )
  await knowledgeFiles.move('doc', 'folder')
  await assert.rejects(
    knowledgeFiles.link({ mode: 'add', fileIds: [], datasetIds: ['kb'] }),
    APIError,
  )
  await knowledgeFiles.link({
    mode: 'add',
    fileIds: ['a', 'b', 'a'],
    datasetIds: ['kb'],
  })
  for (let i = 0; i < 3; i++)
    await assert.rejects(
      knowledgeFiles.link({
        mode: 'add',
        fileIds: ['a', 'b'],
        datasetIds: ['kb'],
      }),
      APIError,
    )
  assert.equal(responses.length, 0)
})

test('saved sources use only an authorized leaf from the ancestry response', async (t) => {
  const root = { id: 'root', parent_id: 'root', name: 'Root', type: 'folder' }
  const entry = {
    id: 'summary+1',
    parent_id: 'root',
    name: 'Pricing.CsV',
    type: 'file',
  }
  let chain = [root, entry]
  const fetch = t.mock.method(globalThis, 'fetch', async (input: string) => {
    assert.equal(new URL(input).pathname, '/api/v1/files/summary%2B1/ancestors')
    return Response.json({ code: 0, data: { parent_folders: chain } })
  })
  assert.equal(await knowledgeFiles.sourceName('../'), null)
  assert.equal(await knowledgeFiles.sourceName('..'), null)
  assert.equal(fetch.mock.callCount(), 0)
  assert.equal(await knowledgeFiles.sourceName(entry.id), entry.name)
  for (chain of [
    [root],
    [entry, { ...root, name: 'sKILLs' }],
    [root, { ...entry, type: 'folder' }],
    [root, { ...entry, id: 'another' }],
  ]) {
    assert.equal(await knowledgeFiles.sourceName(entry.id), null)
  }
})

test('reviewed file edits always bound removals explicitly and never retry rejected writes', async (t) => {
  const bodies: unknown[] = []
  const statuses = [
    { code: 0, data: true },
    { retcode: 0, data: true },
    { retcode: 102, data: false },
  ]
  t.mock.method(
    globalThis,
    'fetch',
    async (input: string, init: RequestInit) => {
      const url = new URL(input)
      assert.equal(init.method, 'POST')
      assert.equal(
        url.pathname + url.search,
        '/api/v1/files/link-to-datasets?mode=replace',
      )
      bodies.push(JSON.parse(String(init.body)))
      return Response.json(statuses.shift())
    },
  )
  const request = {
    mode: 'replace' as const,
    fileId: 'f',
    datasetIds: ['new'],
    remove: [] as string[],
  }
  for (const invalid of [
    { fileId: ' ' },
    { datasetIds: [] },
    { remove: ['new'] },
    { remove: [' id '] },
    { datasetIds: ['a/b'] },
  ])
    await assert.rejects(
      knowledgeFiles.link({ ...request, ...invalid }),
      APIError,
    )
  assert.equal(bodies.length, 0)
  await knowledgeFiles.link(request)
  await knowledgeFiles.link({
    ...request,
    datasetIds: [],
    remove: ['old', 'old'],
  })
  await assert.rejects(
    knowledgeFiles.link({ ...request, remove: ['old'] }),
    APIError,
  )
  assert.deepEqual(bodies, [
    { file_ids: ['f'], kb_ids: ['new'], remove_kb_ids: [] },
    { file_ids: ['f'], kb_ids: [], remove_kb_ids: ['old'] },
    { file_ids: ['f'], kb_ids: ['new'], remove_kb_ids: ['old'] },
  ])
})

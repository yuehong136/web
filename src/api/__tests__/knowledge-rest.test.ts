import assert from 'node:assert/strict'
import test from 'node:test'
import { APIError, apiClient, type RequestConfig } from '../client'
import { knowledgeAPI } from '../knowledge'
import { knowledgeDocumentAPI } from '../knowledge-documents'
import {
  createEmptyDatasetDocument,
  createWebDatasetDocument,
  deleteDatasetDocuments,
  listDatasetDocuments,
  normalizeDatasetDocument,
  uploadDatasetDocument,
  type DatasetDocumentDTO,
} from '../knowledge-rest'
import { UploadXHR } from './helpers/upload-xhr'

test('knowledge facade exposes the domain document client', () => {
  assert.equal(knowledgeAPI.document, knowledgeDocumentAPI)
})

test('chunk management uses canonical RESTful routes and preserves the UI model', async () => {
  const originalGet = apiClient.get
  const originalPost = apiClient.post
  const originalPatch = apiClient.patch
  const originalDelete = apiClient.delete
  const calls: Array<{
    method: string
    endpoint: string
    data?: unknown
    config?: RequestConfig
  }> = []

  apiClient.get = (async (endpoint: string, config?: RequestConfig) => {
    calls.push({ method: 'GET', endpoint, config })
    return {
      total: 1,
      chunks: [
        {
          id: 'chunk-1',
          content: 'hello',
          document_id: 'doc-1',
          important_keywords: ['important'],
          questions: ['question'],
          available: false,
        },
      ],
      doc: {
        id: 'doc-1',
        dataset_id: 'kb-1',
        chunk_method: 'naive',
        chunk_count: 1,
        token_count: 2,
      },
    }
  }) as typeof apiClient.get
  apiClient.post = (async (
    endpoint: string,
    data?: unknown,
    config?: RequestConfig,
  ) => {
    calls.push({ method: 'POST', endpoint, data, config })
    return {
      chunk: { id: 'confirmed-id', dataset_id: 'kb-1', document_id: 'doc-1' },
    }
  }) as typeof apiClient.post
  apiClient.patch = (async (
    endpoint: string,
    data?: unknown,
    config?: RequestConfig,
  ) => {
    calls.push({ method: 'PATCH', endpoint, data, config })
    return true
  }) as typeof apiClient.patch
  apiClient.delete = (async (endpoint: string, config?: RequestConfig) => {
    calls.push({ method: 'DELETE', endpoint, config })
    return {}
  }) as typeof apiClient.delete

  try {
    const listed = await knowledgeDocumentAPI.listChunks({
      kb_id: 'kb-1',
      doc_id: 'doc-1',
      page: 2,
      size: 20,
      available_int: 0,
    })
    assert.equal(listed.chunks[0]?.chunk_id, 'chunk-1')
    assert.equal(listed.chunks[0]?.content_with_weight, 'hello')
    assert.equal(listed.chunks[0]?.available_int, 0)
    assert.equal(listed.doc.kb_id, 'kb-1')
    assert.equal(listed.doc.parser_id, 'naive')

    assert.equal(
      await knowledgeDocumentAPI.createChunk({
        kb_id: 'kb-1',
        doc_id: 'doc-1',
        content_with_weight: 'new chunk',
      }),
      'confirmed-id',
    )
    await knowledgeDocumentAPI.setChunk({
      kb_id: 'kb-1',
      doc_id: 'doc-1',
      chunk_id: 'chunk-1',
      content_with_weight: 'updated chunk',
    })
    await knowledgeDocumentAPI.switchChunks({
      kb_id: 'kb-1',
      doc_id: 'doc-1',
      chunk_ids: ['chunk-1'],
      available_int: 0,
    })
    await knowledgeDocumentAPI.deleteChunks({
      kb_id: 'kb-1',
      doc_id: 'doc-1',
      chunk_ids: ['chunk-1'],
    })
  } finally {
    apiClient.get = originalGet
    apiClient.post = originalPost
    apiClient.patch = originalPatch
    apiClient.delete = originalDelete
  }

  const collection = '/datasets/kb-1/documents/doc-1/chunks'
  assert.deepEqual(
    calls.map((call) => [call.method, call.endpoint]),
    [
      ['GET', collection],
      ['POST', collection],
      ['PATCH', `${collection}/chunk-1`],
      ['PATCH', collection],
      ['DELETE', collection],
    ],
  )
  assert.equal(
    calls.every((call) => call.config?.baseURL?.endsWith('/api')),
    true,
  )
  assert.deepEqual(calls[0]?.config?.params, {
    page: 2,
    page_size: 20,
    keywords: undefined,
    available: false,
  })
  assert.deepEqual(calls[3]?.data, { chunk_ids: ['chunk-1'], available: false })
  assert.deepEqual(calls[4]?.config?.data, { chunk_ids: ['chunk-1'] })
})

test('chunk lists only read the public document and chunk projection', async () => {
  const original = apiClient.get
  const scope = { kb_id: 'kb', doc_id: 'doc' }
  const legacy = {
    chunk_id: 'wrong',
    doc_id: 'wrong',
    content_with_weight: 'wrong',
    important_kwd: ['wrong'],
    question_kwd: ['wrong'],
    img_id: 'wrong',
    position_int: [[1, 2, 3, 4, 5]],
    available_int: 1,
  }
  const doc = { id: 'doc', dataset_id: 'kb', parser_id: 'wrong' }
  const current = {
    ...doc,
    chunk_method: 'naive',
    token_count: 0,
    chunk_count: 1,
  }
  const item = {
    ...legacy,
    id: 'chunk',
    document_id: 'doc',
    content: '',
    available: false,
  }
  const respond = (document: object, row: object) => {
    apiClient.get = (async () => ({
      doc: document,
      total: 1,
      chunks: [row],
    })) as typeof apiClient.get
  }
  try {
    respond(current, item)
    const list = await knowledgeDocumentAPI.listChunks(scope)
    assert.equal(list.doc.parser_id, 'naive')
    const first = list.chunks[0]!
    assert.equal(first.chunk_id, 'chunk')
    assert.equal(first.doc_id, 'doc')
    assert.equal(first.content_with_weight, '')
    assert.equal(first.available_int, 0)
    assert.equal(first.img_id, '')
    assert.deepEqual(first.positions, [])
    assert.deepEqual(first.important_kwd, [])
    assert.deepEqual(first.question_kwd, [])
    respond(doc, item)
    await assert.rejects(knowledgeDocumentAPI.listChunks(scope), APIError)
    respond(current, legacy)
    await assert.rejects(knowledgeDocumentAPI.listChunks(scope), APIError)
  } finally {
    apiClient.get = original
  }
})

test('chunk status requires confirmation even on a successful HTTP response', async () => {
  const originalPatch = apiClient.patch
  apiClient.patch = (async () => ({})) as typeof apiClient.patch
  try {
    await assert.rejects(
      knowledgeDocumentAPI.switchChunks({
        kb_id: 'kb',
        doc_id: 'doc',
        chunk_ids: ['chunk'],
        available_int: 0,
      }),
      APIError,
    )
  } finally {
    apiClient.patch = originalPatch
  }
})

test('chunk image replacement serializes only the PATCH mode and propagates business failure', async () => {
  const originalFetch = globalThis.fetch
  const bodies: Record<string, unknown>[] = []
  let code = 0
  globalThis.fetch = (async (_url, init) => {
    bodies.push(JSON.parse(init?.body as string))
    return new Response(
      JSON.stringify({
        code,
        message: 'Private failure',
        data: {
          chunk: { id: 'new-chunk', dataset_id: 'kb', document_id: 'doc' },
        },
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      },
    )
  }) as typeof fetch
  const params = {
    kb_id: 'kb',
    doc_id: 'doc',
    chunk_id: 'chunk',
    content_with_weight: 'text',
  }
  try {
    await knowledgeDocumentAPI.setChunk(params)
    assert.equal('image_update_mode' in bodies[0], false)
    assert.equal('image_base64' in bodies[0], false)
    await knowledgeDocumentAPI.setChunk({
      ...params,
      image_base64: 'aW1hZ2U=',
      image_update_mode: 'replace',
    })
    assert.equal(bodies[1].image_update_mode, 'replace')
    await knowledgeDocumentAPI.createChunk({
      ...params,
      image_base64: 'aW1hZ2U=',
    })
    assert.equal('image_update_mode' in bodies[2], false)
    code = 102
    await assert.rejects(
      knowledgeDocumentAPI.setChunk({
        ...params,
        image_base64: 'aW1hZ2U=',
        image_update_mode: 'replace',
      }),
      APIError,
    )
  } finally {
    globalThis.fetch = originalFetch
  }
})

const dto: DatasetDocumentDTO = {
  id: 'doc-1',
  name: 'report.pdf',
  type: 'pdf',
  size: 42,
  dataset_id: 'kb-1',
  location: 'report.pdf',
  status: '1',
  run: 'DONE',
  chunk_count: 3,
  token_count: 12,
  created_by: 'user-1',
  create_date: '2026-07-20',
  update_date: '2026-07-20',
  create_time: 1,
  update_time: 2,
  chunk_method: 'naive',
  source_type: 'local',
  progress: 1,
  progress_msg: '',
  process_begin_at: '2026-07-20',
  process_duration: 1,
  meta_fields: {},
  suffix: 'pdf',
}

test('normalizeDatasetDocument keeps the frontend document model stable', () => {
  const document = normalizeDatasetDocument(dto)

  assert.equal(document.kb_id, 'kb-1')
  assert.equal(document.chunk_num, 3)
  assert.equal(document.token_num, 12)
  assert.equal(document.parser_id, 'naive')
  assert.equal(document.run, '3')
})

test('listDatasetDocuments handles both parser fields without dropping custom pipelines', async (t) => {
  t.mock.method(apiClient, 'get', async () => ({
    total: 3,
    docs: [
      dto,
      { ...dto, id: 'doc-2', parser_id: 'book', chunk_method: 'book' },
      {
        ...dto,
        id: 'doc-3',
        parser_id: '',
        chunk_method: '',
        pipeline_id: 'p1',
      },
    ],
  }))

  const { docs } = await listDatasetDocuments({
    kb_id: 'kb-1',
    filter_params: {},
  })
  assert.deepEqual(
    docs.map((doc) => doc.parser_id),
    ['naive', 'book', ''],
  )
  assert.equal(docs[2]?.pipeline_id, 'p1')
})

test('listDatasetDocuments uses the unified RESTful GET route and repeated filters', async () => {
  const originalGet = apiClient.get
  const calls: Array<{ endpoint: string; config?: RequestConfig }> = []
  apiClient.get = (async (endpoint: string, config?: RequestConfig) => {
    calls.push({ endpoint, config })
    return { total: 1, docs: [dto] }
  }) as typeof apiClient.get

  try {
    const result = await listDatasetDocuments({
      kb_id: 'kb/1',
      page: 2,
      page_size: 20,
      keywords: 'quarterly report',
      orderby: 'name',
      desc: false,
      filter_params: {
        run_status: ['1', '3'],
        types: ['pdf'],
        suffix: ['pdf', 'txt'],
        metadata: { author: ['alice'] },
        return_empty_metadata: true,
      },
    })

    assert.equal(result.docs[0]?.run, '3')
  } finally {
    apiClient.get = originalGet
  }

  assert.equal(calls.length, 1)
  const endpoint = calls[0]?.endpoint ?? ''
  const url = new URL(endpoint, 'http://multirag.local')
  assert.equal(url.pathname, '/v1/datasets/kb%2F1/documents')
  assert.equal(url.searchParams.get('page'), '2')
  assert.equal(url.searchParams.get('page_size'), '20')
  assert.equal(url.searchParams.get('keywords'), 'quarterly report')
  assert.equal(url.searchParams.get('orderby'), 'name')
  assert.equal(url.searchParams.get('desc'), 'false')
  assert.deepEqual(url.searchParams.getAll('run_status'), ['1', '3'])
  assert.deepEqual(url.searchParams.getAll('types'), ['pdf'])
  assert.deepEqual(url.searchParams.getAll('suffix'), ['pdf', 'txt'])
  assert.deepEqual(JSON.parse(url.searchParams.get('metadata') ?? ''), {
    author: ['alice'],
  })
  assert.equal(url.searchParams.get('return_empty_metadata'), 'true')
  assert.equal(calls[0]?.config?.baseURL?.endsWith('/api'), true)
})

test('listByIds repeats the ids and returns no document it was not asked for', async () => {
  const originalGet = apiClient.get
  const calls: string[] = []
  apiClient.get = (async (endpoint: string) => {
    calls.push(endpoint)
    return { total: 2, docs: [dto, { ...dto, id: 'someone-else' }] }
  }) as typeof apiClient.get
  try {
    const docs = await knowledgeDocumentAPI.listByIds('kb-1', [dto.id, 'gone'])
    assert.deepEqual(
      docs.map(({ id }) => id),
      [dto.id],
    )
  } finally {
    apiClient.get = originalGet
  }
  const { searchParams } = new URL(calls[0], 'http://multirag.local')
  assert.deepEqual(searchParams.getAll('ids'), [dto.id, 'gone'])
  assert.equal(searchParams.get('page_size'), '2')
})

type DeleteCall = { endpoint: string; config?: RequestConfig }
type LegacyCall = { endpoint: string; data: unknown }

const withDeleteStubs = async (
  restful: (endpoint: string, config?: RequestConfig) => Promise<unknown>,
  run: (calls: {
    deletes: DeleteCall[]
    legacy: LegacyCall[]
  }) => Promise<void>,
) => {
  const originalDelete = apiClient.delete
  const originalPost = apiClient.post
  const deletes: DeleteCall[] = []
  const legacy: LegacyCall[] = []

  apiClient.delete = (async (endpoint: string, config?: RequestConfig) => {
    deletes.push({ endpoint, config })
    return restful(endpoint, config)
  }) as typeof apiClient.delete
  apiClient.post = (async (endpoint: string, data: unknown) => {
    legacy.push({ endpoint, data })
    return undefined
  }) as typeof apiClient.post

  try {
    await run({ deletes, legacy })
  } finally {
    apiClient.delete = originalDelete
    apiClient.post = originalPost
  }
}

test('deleteDatasetDocuments calls the RESTful route with the id list in the body', async () => {
  await withDeleteStubs(
    async () => ({ deleted: 2 }),
    async ({ deletes, legacy }) => {
      await deleteDatasetDocuments('kb/1', ['doc-1', 'doc-2'])

      assert.equal(deletes.length, 1)
      assert.equal(deletes[0]?.endpoint, '/v1/datasets/kb%2F1/documents')
      assert.deepEqual(deletes[0]?.config?.data, { ids: ['doc-1', 'doc-2'] })
      assert.equal(deletes[0]?.config?.baseURL?.endsWith('/api'), true)
      assert.equal(legacy.length, 0, '新路由可用时不得再打旧端点')
    },
  )
})

test('document deletion never retries a failed DELETE against another endpoint', async () => {
  for (const status of [404, 405]) {
    const error = new APIError(status, 'HTTP_ERROR', `HTTP ${status}`)
    await withDeleteStubs(
      async () => {
        throw error
      },
      async ({ deletes, legacy }) => {
        await assert.rejects(
          () => deleteDatasetDocuments('kb-1', ['doc-1']),
          error,
        )
        assert.equal(deletes.length, 1)
        assert.equal(legacy.length, 0)
      },
    )
  }
})

test('document deletion requires a confirmed count even for a rewritten 404', async () => {
  for (const result of [
    { detail: 'Not Found' },
    null,
    {},
    { deleted: '1' },
    { deleted: 0 },
    { deleted: 2 },
  ]) {
    await withDeleteStubs(
      async () => result,
      async ({ deletes, legacy }) => {
        await assert.rejects(() => deleteDatasetDocuments('kb-1', ['doc-1']), {
          code: 'INVALID_DOCUMENT_RESPONSE',
        })
        assert.equal(deletes.length, 1)
        assert.equal(legacy.length, 0)
      },
    )
  }
})

test('document deletion requires a dataset and a nonempty selection before sending', async () => {
  await withDeleteStubs(
    async () => ({ deleted: 1 }),
    async ({ deletes, legacy }) => {
      await assert.rejects(() => deleteDatasetDocuments(' ', ['doc-1']))
      await assert.rejects(() => deleteDatasetDocuments('kb-1', []))
      await assert.rejects(() => deleteDatasetDocuments('kb-1', ['doc-1', '']))
      assert.equal(deletes.length, 0)
      await deleteDatasetDocuments('kb-1', ['s3:bucket/a', 's3:bucket/a'])
      assert.equal(deletes.length, 1)
      assert.equal(legacy.length, 0)
    },
  )
})

test('deleteDatasetDocuments surfaces real failures instead of retrying the legacy route', async () => {
  await withDeleteStubs(
    async () => {
      throw new APIError(200, '102', "You don't own the dataset kb-1.")
    },
    async ({ legacy }) => {
      await assert.rejects(
        () => deleteDatasetDocuments('kb-1', ['doc-1']),
        /You don't own the dataset/,
      )
      assert.equal(legacy.length, 0, '业务错误不得退回旧端点重删一次')
    },
  )
})

test('document create modes use the REST contract and created documents read back', async () => {
  const originalFetch = globalThis.fetch
  const calls: Array<{ url: URL; init?: RequestInit }> = []
  const storedDocs: DatasetDocumentDTO[] = []
  const respond = (data: unknown, code = 0) =>
    new Response(
      JSON.stringify({ code, message: code ? 'Rejected' : '', data }),
      {
        status: 200,
        headers: { 'content-type': 'application/json' },
      },
    )

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input))
    calls.push({ url, init })
    if (init?.method === 'GET') {
      return respond({ total: storedDocs.length, docs: storedDocs })
    }
    const mode = url.searchParams.get('type')
    const name =
      mode === 'web'
        ? (init?.body as FormData).get('name')
        : JSON.parse(String(init?.body)).name
    const id = mode === 'web' ? 'doc-web' : 'doc-empty'
    const stored = {
      ...dto,
      id,
      name: mode === 'web' ? `${name}.pdf` : name,
      dataset_id: 'kb/1',
      run: 'UNSTART',
    }
    storedDocs.push(stored)
    return respond(stored)
  }) as typeof fetch

  try {
    const web = await createWebDatasetDocument(
      'kb/1',
      'Article',
      'https://example.com/article',
    )
    const empty = await createEmptyDatasetDocument('kb/1', 'Draft.txt')
    assert.equal(web.id, 'doc-web')
    assert.equal(empty.id, 'doc-empty')

    const readback = await listDatasetDocuments({
      kb_id: 'kb/1',
      filter_params: {},
    })
    assert.deepEqual(
      readback.docs.map((document) => [
        document.id,
        document.name,
        document.run,
      ]),
      [
        ['doc-web', 'Article.pdf', '0'],
        ['doc-empty', 'Draft.txt', '0'],
      ],
    )
  } finally {
    globalThis.fetch = originalFetch
  }

  for (const call of calls) {
    assert.equal(call.url.pathname, '/api/v1/datasets/kb%2F1/documents')
  }
  assert.deepEqual(
    calls.map((call) => [call.init?.method, call.url.searchParams.get('type')]),
    [
      ['POST', 'web'],
      ['POST', 'empty'],
      ['GET', null],
    ],
  )
  const webForm = calls[0]?.init?.body as FormData
  assert.ok(webForm instanceof FormData)
  assert.equal(webForm.get('name'), 'Article')
  assert.equal(webForm.get('url'), 'https://example.com/article')
  assert.equal(
    (calls[0]?.init?.headers as Record<string, string>)['Content-Type'],
    undefined,
  )
  assert.deepEqual(JSON.parse(String(calls[1]?.init?.body)), {
    name: 'Draft.txt',
  })
  assert.equal(
    (calls[1]?.init?.headers as Record<string, string>)['Content-Type'],
    'application/json',
  )
})

test('document creation surfaces business errors without reporting success', async () => {
  const originalFetch = globalThis.fetch
  let calls = 0
  globalThis.fetch = (async () => {
    calls += 1
    return new Response(
      JSON.stringify({
        code: 102,
        message: 'Duplicated document name',
        data: null,
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    )
  }) as typeof fetch

  try {
    for (const create of [
      () => createWebDatasetDocument('kb-1', 'Article', 'https://example.com'),
      () => createEmptyDatasetDocument('kb-1', 'Article'),
    ]) {
      await assert.rejects(create, (error: unknown) => {
        assert.ok(error instanceof APIError)
        assert.equal(error.code, '102')
        return true
      })
    }
    assert.equal(calls, 2)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('document creation rejects an incomplete success payload', async () => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ code: 0, data: { name: 'Draft.txt' } }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    })) as typeof fetch

  try {
    await assert.rejects(
      () => createEmptyDatasetDocument('kb-1', 'Draft.txt'),
      (error: unknown) => {
        assert.ok(error instanceof APIError)
        assert.equal(error.code, 'INVALID_DOCUMENT_RESPONSE')
        return true
      },
    )
  } finally {
    globalThis.fetch = originalFetch
  }
})

const withUploadXHR = async (run: () => Promise<void>) => {
  const original = globalThis.XMLHttpRequest
  UploadXHR.instances = []
  globalThis.XMLHttpRequest = UploadXHR as unknown as typeof XMLHttpRequest
  try {
    await run()
  } finally {
    globalThis.XMLHttpRequest = original
  }
}

test('a document upload sends one file by its own name, with progress and no time limit', () =>
  withUploadXHR(async () => {
    const file = new File(['name\tvalue\nalpha\t0'], 'records.csv')
    // The browser puts a chosen folder's path into the name unless told not to.
    Object.defineProperty(file, 'webkitRelativePath', {
      value: 'reports/2026/records.csv',
    })
    const progress: number[] = []
    const upload = uploadDatasetDocument('kb/one', file, {
      onProgress: (percent) => progress.push(percent),
    })
    const [xhr] = UploadXHR.instances
    assert.equal(
      new URL(xhr.url).pathname + new URL(xhr.url).search,
      '/api/v1/datasets/kb%2Fone/documents?type=local',
    )
    assert.deepEqual([...xhr.body!.keys()], ['file'])
    const sent = xhr.body!.get('file') as File
    assert.equal(sent.name, 'records.csv')
    assert.equal(await sent.text(), await file.text())
    assert.equal(xhr.headers['Content-Type'], undefined)
    assert.equal(xhr.timeout, 0)
    xhr.progress(1, 4)
    assert.deepEqual(progress, [25])
    const stored = [{ ...dto, id: 'doc-local', name: file.name }]
    xhr.respond({ code: 0, data: stored })
    assert.deepEqual(await upload, stored)
  }))

test('a document upload ends as an error when the service refuses the file inside HTTP 200', () =>
  withUploadXHR(async () => {
    for (const code of [102, 500]) {
      const upload = uploadDatasetDocument('kb', new File(['x'], 'bad.tsv'))
      UploadXHR.instances
        .at(-1)!
        .respond({ code, message: 'private parser detail', data: [] })
      await assert.rejects(upload, { status: 200, code: String(code) })
    }
  }))

test('a cancelled document upload ends its request', () =>
  withUploadXHR(async () => {
    const request = new AbortController()
    const upload = uploadDatasetDocument('kb', new File(['x'], 'a.txt'), {
      signal: request.signal,
    })
    request.abort()
    await assert.rejects(upload, { code: 'CANCELLED' })
    assert.equal(UploadXHR.instances[0].aborted, true)
  }))

test('a spreadsheet upload carries its own column roles as JSON', () =>
  withUploadXHR(async () => {
    for (const role of ['indexing', 'metadata']) {
      const parser_config = {
        table_column_mode: 'manual',
        table_column_roles: { a: role },
      }
      void uploadDatasetDocument('kb', new File(['a\n1'], `${role}.csv`), {
        parser_config,
      })
      const body = UploadXHR.instances.at(-1)!.body!
      assert.equal(body.getAll('file').length, 1)
      assert.deepEqual(
        JSON.parse(String(body.get('parser_config'))),
        parser_config,
      )
    }
  }))

test('chunk creation requires a returned ID in the requested dataset and document', async (t) => {
  const scoped = { id: 'new', dataset_id: 'kb', document_id: 'doc' }
  let chunk: unknown
  t.mock.method(apiClient, 'post', async () => ({ chunk }))
  for (chunk of [
    undefined,
    { ...scoped, id: '' },
    { ...scoped, dataset_id: 'another' },
    { ...scoped, document_id: 'another' },
  ]) {
    await assert.rejects(
      knowledgeDocumentAPI.createChunk({
        kb_id: 'kb',
        doc_id: 'doc',
        content_with_weight: 'new text',
      }),
      APIError,
    )
  }
})

test('builtin methods use the server catalog without DSL, unknown ids or enabled aliases of disabled templates', async () => {
  const originalGet = apiClient.get
  const signal = new AbortController().signal
  try {
    apiClient.get = (async (path: string, config?: RequestConfig) => {
      assert.equal(path, '/v1/pipelines')
      assert.deepEqual(config?.params, { type: 'builtin' })
      assert.equal(config?.signal, signal)
      return {
        total: 5,
        canvas: [
          {
            id: 'general',
            title: 'General',
            enabled: false,
            dsl: { opaque: true },
          },
          { id: 'naive', title: 'General', enabled: true },
          { id: 'knowledge_graph', title: 'Graph', enabled: true },
          { id: 'unknown', title: 'Future', enabled: true },
          { id: 'qa', title: 'Q&A', enabled: true, dsl: { opaque: true } },
        ],
      }
    }) as typeof apiClient.get
    assert.deepEqual(await knowledgeAPI.knowledgeBase.builtinParsers(signal), [
      { parser_id: 'naive', title: 'General', enabled: false },
      { parser_id: 'qa', title: 'Q&A', enabled: true },
    ])
    for (const invalid of [
      [{ parser_id: 'qa', title: 'Q&A', enabled: true }],
      { total: 1, canvas: [{ parser_id: 'qa', title: 'Q&A', enabled: true }] },
      { total: 1, canvas: [{ id: 'qa', title: 'Q&A' }] },
      { total: 1, canvas: [] },
    ]) {
      apiClient.get = (async () => invalid) as typeof apiClient.get
      await assert.rejects(
        knowledgeAPI.knowledgeBase.builtinParsers(),
        APIError,
      )
    }
    apiClient.get = (async () => ({
      total: 0,
      canvas: [],
    })) as typeof apiClient.get
    assert.deepEqual(await knowledgeAPI.knowledgeBase.builtinParsers(), [])
  } finally {
    apiClient.get = originalGet
  }
})

test('runtime probe uses the public REST endpoint and only accepts the Go marker', async () => {
  const get = apiClient.get
  let value: unknown = { language: 'go' }
  apiClient.get = (async (path: string, config?: RequestConfig) => {
    assert.equal(path, '/v1/language')
    assert.ok(config?.baseURL?.endsWith('/api'))
    assert.equal(config?.skipAuth, true)
    return value
  }) as typeof apiClient.get
  try {
    assert.equal(await knowledgeAPI.knowledgeBase.backendLanguage(), 'go')
    for (value of [{ language: 'python' }, { language: 'Go' }, null, {}]) {
      assert.equal(await knowledgeAPI.knowledgeBase.backendLanguage(), 'python')
    }
  } finally {
    apiClient.get = get
  }
})

test('dataset content language round-trips directly in both runtimes', async (t) => {
  const puts: unknown[] = []
  t.mock.method(apiClient, 'put', async (path: string, body: unknown) => {
    assert.equal(path, '/v1/datasets/kb')
    puts.push(body)
    return { id: 'kb', name: 'Library', language: 'English' }
  })
  for (const runtime of ['python', 'go'] as const) {
    const data = { kb_id: 'kb', name: 'Library' }
    const saved = await knowledgeAPI.knowledgeBase.update(
      { ...data, language: 'English' },
      runtime,
    )
    assert.equal(saved.language, 'English')
    assert.deepEqual(puts.pop(), {
      name: 'Library',
      language: 'English',
    })
    await knowledgeAPI.knowledgeBase.update(data, runtime)
    assert.deepEqual(puts.pop(), { name: 'Library' })
  }
})

test('document keyword windows carry the canonical weighted text, image and position projection', async () => {
  const original = apiClient.get
  const positions = [[2, 5, 7, 9, 15]]
  apiClient.get = (async (path: string, config?: RequestConfig) => {
    assert.equal(path, '/datasets/kb/documents/doc/chunks')
    assert.deepEqual(config?.params, {
      page: 3,
      page_size: 7,
      keywords: '  fixture  ',
      available: true,
    })
    return {
      total: 15,
      doc: { id: 'doc', dataset_id: 'kb', chunk_method: 'naive' },
      chunks: [
        {
          id: 'last',
          document_id: 'doc',
          content: '**weighted**',
          image_id: 'kb/image',
          doc_type_kwd: 'image',
          positions,
          available: true,
        },
      ],
    }
  }) as typeof apiClient.get
  try {
    const result = await knowledgeDocumentAPI.listChunks({
      kb_id: 'kb',
      doc_id: 'doc',
      keywords: '  fixture  ',
      page: 3,
      size: 7,
      available_int: 1,
    })
    assert.equal(result.total, 15)
    assert.equal(result.chunks[0]?.content_with_weight, '**weighted**')
    assert.equal(result.chunks[0]?.img_id, 'kb/image')
    assert.equal(result.chunks[0]?.doc_type_kwd, 'image')
    assert.deepEqual(result.chunks[0]?.positions, positions)
  } finally {
    apiClient.get = original
  }
})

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
      if (url.pathname.includes('/artifacts/'))
        return Response.json({
          code: 0,
          data: {
            ...page,
            can_edit: true,
            content_md_rendered: 'Updated content',
          },
        })
      if (url.pathname.includes('/skills/'))
        return Response.json({
          code: 0,
          data: {
            id: 'page',
            kb_id: 'kb',
            kwd: 'folder/A & B',
            content_md: 'Page',
            title: 'Page',
            source_doc_ids: [],
            inlinks: [],
            outlinks: [],
          },
        })
      return Response.json({ code: 0, data: { items: [], id: 'accepted' } })
    },
  )
  const page = {
    page_type: 'concept',
    slug: 'folder/A & B',
    title: 'New',
  }
  await compilationAPI.search('kb', 'A & B + 1')
  await compilationAPI.article('kb', page)
  await compilationAPI.update('kb', page, 'Updated content')
  await compilationAPI.skill('kb', 'folder/A & B')
  await compilationAPI.structure('kb', 'doc')
  await knowledgeIndexAPI.run('kb', 'wiki')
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
  assert.equal(calls[5].url.searchParams.get('type'), 'wiki')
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
        kind: 'wiki',
        config,
      },
    ],
  }
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(new URL(url).pathname, '/api/v1/compilation-template-groups')
    assert.equal(init.method, 'POST')
    assert.deepEqual(JSON.parse(String(init.body)), {
      name: 'Atlas',
      description: '',
      templates: [{ name: 'Wiki', description: '', kind: 'wiki', config }],
    })
    return Response.json({ code: 102, message: 'Rejected', data: false })
  })
  await assert.rejects(compilationAPI.saveGroup(input), APIError)
})

test('conversation templates retain graph extraction and synthesis settings when saved and edited', async (t) => {
  const templates = ['session_graph', 'session_essence'].map((kind) => ({
    id: kind,
    kind,
    display_name: kind,
    config: {
      kind: 'knowledge_graph',
      entity: [{ name: 'topic', example: 'Shared release' }],
      synthesis: { enabled: kind === 'session_essence' },
    },
  }))
  const methods: string[] = []
  t.mock.method(globalThis, 'fetch', async (_: string, init: RequestInit) => {
    methods.push(String(init.method))
    const payload = JSON.parse(String(init.body))
    assert.deepEqual(
      payload.templates,
      templates.map(({ kind, config }) => ({
        kind,
        name: kind,
        config,
        description: '',
      })),
    )
    return Response.json({ code: 0, data: { ...payload, id: 'saved' } })
  })
  const group = await compilationAPI.saveGroup({
    name: 'Conversations',
    templates,
  })
  await compilationAPI.saveGroup({ ...group, name: 'Updated' })
  assert.deepEqual(methods, ['POST', 'PUT'])
})

test('wiki layouts load by ID and preserve multiple presets per topic', async (t) => {
  const presets = ['brand', 'market'].map((id) => ({
    id,
    topic: 'marketing',
    instruction: 'Preserve sources',
    example: '# ' + id,
  }))
  t.mock.method(globalThis, 'fetch', async (input: string) => {
    assert.equal(
      new URL(input).pathname,
      '/api/v1/compilation-templates/wiki-presets',
    )
    return Response.json({ code: 0, data: presets })
  })
  assert.deepEqual(await compilationAPI.wikiPresets(), presets)
})

test('Wiki fails closed on incomplete layouts and ambiguous preset IDs without retrying', async (t) => {
  const row = {
    id: 'brand',
    topic: 'marketing',
    instruction: 'Instructions',
    example: 'Page',
  }
  const replies = [[{ ...row, example: undefined }], [row, row], [null], {}]
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ code: 0, data: replies.shift() }),
  )
  for (let count = 1; count <= 4; count++) {
    await assert.rejects(compilationAPI.wikiPresets(), APIError)
    assert.equal(fetch.mock.callCount(), count)
  }
})

test('RAPTOR tree deletion targets only the selected scope and never accepts a missing acknowledgement', async (t) => {
  const calls: URL[] = []
  const replies = [
    { code: 403, message: 'Denied' },
    { code: 0, data: { deleted: 0 } },
    { code: 0, data: true },
    { code: 0, data: { deleted: 1 } },
  ]
  t.mock.method(
    globalThis,
    'fetch',
    async (input: string, init: RequestInit) => {
      calls.push(new URL(input))
      assert.equal(init.method, 'DELETE')
      return Response.json(replies.shift())
    },
  )
  await assert.rejects(
    compilationAPI.deleteRaptorTree('kb', '../doc'),
    APIError,
  )
  for (let i = 0; i < 3; i++)
    await assert.rejects(
      compilationAPI.deleteRaptorTree('kb', 'doc + 1'),
      APIError,
    )
  await compilationAPI.deleteRaptorTree('kb', 'graph_raptor_x')
  assert.equal(calls.length, 4)
  calls.forEach((url, index) => {
    assert.equal(
      url.pathname,
      '/api/v1/datasets/kb/documents/' +
        (index === 3 ? 'graph_raptor_x' : 'doc%20%2B%201') +
        '/structure/graph',
    )
    assert.deepEqual([...url.searchParams], [['template_id', 'raptor']])
  })
})

test('the exact topic selects a folder and clearing it includes legacy pages', async (t) => {
  const urls: URL[] = []
  t.mock.method(globalThis, 'fetch', async (input: string) => {
    urls.push(new URL(input))
    return Response.json({
      code: 0,
      data: {
        items: [{ topic, title: 'Water', slug: 'ocean', page_count: 7 }],
        total: 201,
      },
    })
  })
  const topic = 'Atlas / 太阳 + Oceans'
  const folders = await compilationAPI.artifactTopics('shared kb', {
    page: 2,
    page_size: 100,
  })
  assert.equal(folders.items[0]?.page_count, 7)
  await compilationAPI.articles('shared kb', 1, topic)
  await compilationAPI.articles('shared kb', 1)
  assert.equal(
    urls[0].pathname,
    '/api/v1/datasets/shared%20kb/artifacts/topics',
  )
  assert.deepEqual(Object.fromEntries(urls[0].searchParams), {
    page: '2',
    page_size: '100',
  })
  assert.equal(urls[1].searchParams.get('topic'), topic)
  assert.equal(urls[2].searchParams.has('topic'), false)
})

test('the Wiki catalogue verifies typed identities and every page before showing results', async (t) => {
  const items = Array.from({ length: 203 }, (_, i) => ({
    slug: 'entry-' + Math.floor(i / 2),
    page_type: i % 2 ? 'entity' : 'concept',
    title: 'Wind ' + i,
    topic: 'Energy',
  }))
  const urls: URL[] = []
  let total = 0
  let fault = ''
  t.mock.method(globalThis, 'fetch', async (input: string) => {
    const url = new URL(input)
    urls.push(url)
    const offset = (Number(url.searchParams.get('page')) - 1) * 100
    const page = items.slice(offset, Math.min(total, offset + 100))
    if (offset && fault === 'duplicate') page[0] = items[0]
    return Response.json({
      code: 0,
      data: {
        total: offset && fault === 'drift' ? total + 1 : total,
        items: offset && fault === 'missing' ? [] : page,
      },
    })
  })
  await compilationAPI.articles('kb', 1, 'Energy')
  assert.equal(urls[0].searchParams.get('topic'), 'Energy')
  for (total of [0, 100, 101, 203]) {
    urls.length = 0
    assert.deepEqual(
      await compilationAPI.allArticles('kb'),
      items.slice(0, total),
    )
    assert.equal(urls.length, Math.max(1, Math.ceil(total / 100)))
    urls.forEach((url, index) => {
      assert.equal(url.pathname, '/api/v1/datasets/kb/artifacts')
      assert.deepEqual(Object.fromEntries(url.searchParams), {
        page: String(index + 1),
        page_size: '100',
      })
    })
  }
  for (fault of ['duplicate', 'missing', 'drift'])
    await assert.rejects(compilationAPI.allArticles('kb'), APIError)
  const stop = new AbortController()
  stop.abort()
  await assert.rejects(compilationAPI.allArticles('kb', stop.signal), {
    name: 'AbortError',
  })
})

test('a slash-prefixed first segment can equal the page type without losing a level', async (t) => {
  const page = { page_type: 'entity', slug: 'entity/春 #1%', title: 'Spring' }
  let requests = 0
  t.mock.method(globalThis, 'fetch', async (input: string) => {
    requests++
    const url = new URL(input)
    assert.equal(
      url.pathname,
      '/api/v1/datasets/kb/artifacts/entity/entity/' +
        encodeURIComponent('春 #1%'),
    )
    return Response.json({
      code: 0,
      data: { ...page, slug: '春 #1%', content_md_rendered: 'different' },
    })
  })
  await assert.rejects(compilationAPI.article('kb', page), APIError)
  await assert.rejects(compilationAPI.update('kb', page, 'changed'), APIError)
  assert.equal(requests, 2)
})

test('revision details stay scoped to the active dataset and page', async (t) => {
  const key = 'topic/a & b'
  const page = { slug: 'a & b', title: 'a', page_type: 'topic' }
  const snapshot = {
    id: 'rev',
    slug: key,
    kb_id: 'kb',
    content_after: 'updated',
    diff: '+updated',
  }
  const calls: { url: URL; init: RequestInit }[] = []
  t.mock.method(
    globalThis,
    'fetch',
    async (input: string, init: RequestInit) => {
      const url = new URL(input)
      calls.push({ url, init })
      return Response.json({
        code: 0,
        data:
          init.method === 'PUT'
            ? { ...page, content_md_rendered: 'updated', can_edit: true }
            : url.pathname.endsWith('/commits')
              ? { commits: [snapshot], total: 1 }
              : snapshot,
      })
    },
  )
  await compilationAPI.update('kb', page, 'updated', 'Describe the harvest')
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), {
    content_md: 'updated',
    comments: 'Describe the harvest',
  })
  await compilationAPI.revisions('kb', key, 2)
  assert.deepEqual(Object.fromEntries(calls[1].url.searchParams), {
    slug: key,
    page: '2',
    page_size: '20',
  })
  assert.deepEqual(await compilationAPI.revision('kb', key, 'rev'), snapshot)
  assert.equal(calls[2].url.pathname, '/api/v1/datasets/kb/commits/rev')
  await assert.rejects(compilationAPI.revisions('other', key, 1), APIError)
  await assert.rejects(
    compilationAPI.revision('kb', 'topic/other', 'rev'),
    APIError,
  )
  await assert.rejects(compilationAPI.revision('kb', key, '..'), APIError)
})

test('renaming an extraction template preserves its child ID and custom fields', async (t) => {
  t.mock.method(
    globalThis,
    'fetch',
    async (input: string, init: RequestInit) => {
      assert.equal(
        new URL(input).pathname,
        '/api/v1/compilation-template-groups/group',
      )
      assert.equal(init.method, 'PUT')
      const body = JSON.parse(String(init.body))
      assert.deepEqual(body.templates, [
        {
          id: 'child',
          kind: 'timeline',
          name: 'History',
          description: '',
          config: {
            entity: { fields: [{ type: 'date', description: 'Event date' }] },
          },
        },
      ])
      return Response.json({ code: 0, data: { id: 'group', ...body } })
    },
  )
  await compilationAPI.saveGroup({
    id: 'group',
    name: 'Articles',
    templates: [
      {
        id: 'child',
        kind: 'timeline',
        display_name: 'History',
        name: 'Timeline',
        config: {
          entity: { fields: [{ type: 'date', description: 'Event date' }] },
        },
      },
    ],
  })
})

test('compiled skill operations require the selected dataset, path, and a confirmed deletion', async (t) => {
  const calls: string[] = []
  let data: unknown = { deleted: 2 }
  t.mock.method(
    globalThis,
    'fetch',
    async (input: string, init: RequestInit) => {
      calls.push(init.method + ' ' + new URL(input).pathname)
      return Response.json({ code: 0, data })
    },
  )
  assert.equal(
    (await compilationAPI.deleteSkills('kb', 'root/北 #1')).deleted,
    2,
  )
  await compilationAPI.deleteSkills('kb')
  for (const key of ['', '.', '..', '/other', 'sub/../item', 'a\\b'])
    assert.throws(() => compilationAPI.deleteSkills('kb', key), APIError)
  assert.deepEqual(calls, [
    'DELETE /api/v1/datasets/kb/skills/root/%E5%8C%97%20%231',
    'DELETE /api/v1/datasets/kb/skills',
  ])
  for (const invalid of [null, {}, { deleted: -1 }, { deleted: '1' }]) {
    data = invalid
    await assert.rejects(compilationAPI.deleteSkills('kb'), APIError)
  }
  const node = {
    kwd: 'root',
    title: 'Root',
    page_type: 'skill',
    inlinks: 0,
    outlinks: 0,
    children: [],
  }
  data = { kb_id: 'kb', skill_with_weight: [] }
  await assert.rejects(compilationAPI.skills('kb'), APIError)
  data = { kb_id: 'kb', total: 2, tree: [node] }
  await assert.rejects(compilationAPI.skills('kb'), APIError)
  data = { kb_id: 'other', total: 1, tree: [node] }
  await assert.rejects(compilationAPI.skills('kb'), APIError)
  data = { kb_id: 'kb', total: 2, tree: [node, node] }
  await assert.rejects(compilationAPI.skills('kb'), APIError)
  data = { kb_id: 'kb', total: 1, tree: [node] }
  assert.equal((await compilationAPI.skills('kb'))?.can_delete, undefined)
  data = {
    kb_id: 'kb',
    id: 'page',
    kwd: 'root',
    title: 'Root',
    content_md: 'page',
    inlinks: [],
    outlinks: [],
    source_doc_ids: [],
  }
  await assert.rejects(compilationAPI.skill('kb', 'other'), APIError)
})

test('navigation removes exactly a selected row or an explicitly confirmed publication', async (t) => {
  const calls: string[] = []
  const revision = 'e'.repeat(64)
  t.mock.method(
    globalThis,
    'fetch',
    async (input: string, init: RequestInit) => {
      const url = new URL(input)
      assert.equal(init.method, 'DELETE')
      assert.equal(url.searchParams.get('revision'), revision)
      calls.push(url.pathname)
      return Response.json({
        code: 0,
        data: { deleted: calls.length > 2 ? '1' : 1 },
      })
    },
  )
  assert.throws(
    () => compilationAPI.deleteNavigation('kb', revision, { node: '' }),
    APIError,
  )
  assert.throws(
    () => compilationAPI.deleteNavigation('kb', revision, { node: '../all' }),
    APIError,
  )
  assert.throws(
    () => compilationAPI.deleteNavigation('kb', '', { all: true }),
    APIError,
  )
  await compilationAPI.deleteNavigation('kb', revision, { node: 'item #1' })
  await compilationAPI.deleteNavigation('kb', revision, { all: true })
  assert.deepEqual(calls, [
    '/api/v1/datasets/kb/navigation/item%20%231',
    '/api/v1/datasets/kb/navigation',
  ])
  await assert.rejects(
    compilationAPI.deleteNavigation('kb', revision, { node: 'leaf' }),
    APIError,
  )
})

test('source comparisons encode dataset and type and reject incomplete provenance', async (t) => {
  const comparison = {
    newly_uploaded: 1,
    removed: 0,
    newly_uploaded_doc_ids: ['doc'],
    removed_doc_ids: [],
    eligible_doc_ids: ['doc'],
    involved_doc_ids: [],
  }
  const kinds: (string | null)[] = []
  let data: unknown = comparison
  t.mock.method(globalThis, 'fetch', async (input: string) => {
    assert.equal(
      new URL(input).pathname,
      '/api/v1/datasets/a%20b/artifacts/alteration',
    )
    kinds.push(new URL(input).searchParams.get('kind'))
    return Response.json({ code: 0, data })
  })
  assert.deepEqual(await compilationAPI.sourceChanges('a b'), comparison)
  for (const kind of ['graph', 'mindmap', 'timeline', 'tree'] as const)
    assert.deepEqual(
      await compilationAPI.sourceChanges('a b', kind),
      comparison,
    )
  assert.deepEqual(kinds, ['wiki', 'graph', 'mindmap', 'timeline', 'tree'])
  for (data of [
    null,
    { ...comparison, removed: 2 },
    { ...comparison, involved_doc_ids: [42] },
    { ...comparison, eligible_doc_ids: ['one', 'one'] },
  ]) {
    await assert.rejects(compilationAPI.sourceChanges('a b'), APIError)
  }
})

test('dataset graph reads use a kind while jobs trace a distinct structure task', async (t) => {
  const calls: { url: string; method: string }[] = []
  t.mock.method(
    globalThis,
    'fetch',
    async (input: string, init: RequestInit) => {
      const url = new URL(input)
      calls.push({
        url: url.pathname + url.search,
        method: init.method ?? 'GET',
      })
      return Response.json({
        code: 0,
        data: {
          templates: [],
          kind: 'knowledge_graph',
          stale: false,
          can_write: true,
        },
      })
    },
  )
  await compilationAPI.datasetStructure('first', 'graph')
  await knowledgeIndexAPI.run('first', 'structure_graph')
  await knowledgeIndexAPI.trace('first', 'structure')
  await knowledgeIndexAPI.delete('first', 'structure_graph', {
    taskId: 'run+1',
    wipe: false,
  })
  assert.deepEqual(
    calls.map(({ method, url }) => [method, url.slice(url.indexOf('/v1/'))]),
    [
      ['GET', '/v1/datasets/first/artifacts/structure?kind=graph'],
      ['POST', '/v1/datasets/first/index?type=structure_graph'],
      ['GET', '/v1/datasets/first/index?type=structure'],
      [
        'DELETE',
        '/v1/datasets/first/index?type=structure_graph&wipe=false&task_id=run%2B1',
      ],
    ],
  )
})

test('graph queries preserve document, projection, keyword and wiki limit as independent fields', async (t) => {
  const requests: URL[] = []
  t.mock.method(globalThis, 'fetch', async (input: string) => {
    requests.push(new URL(input))
    return Response.json({ code: 0, data: { templates: [] } })
  })
  const keywords = 'A & B + 星'
  await compilationAPI.structure('kb', 'doc', keywords)
  await compilationAPI.datasetStructure('kb', 'mindmap', undefined, keywords)
  await compilationAPI.graph('kb', {
    top_n: 64,
    node: 'topic/first?a',
    keywords,
  })
  await compilationAPI.graph('kb')
  assert.deepEqual(
    requests.map((url) => Object.fromEntries(url.searchParams)),
    [
      { keywords },
      { kind: 'mindmap', keywords },
      { top_n: '64', node: 'topic/first?a', keywords },
      {},
    ],
  )
  assert.match(requests[0].pathname, /\/documents\/doc\/structure\/graph$/)
})

test('the editor never treats a missing or mismatched detail response as a new group', async (t) => {
  const replies = [
    null,
    { id: 'other', templates: [] },
    { id: 'mine' },
    { id: 'mine', templates: [{ id: 'child' }] },
    { id: 'mine', templates: [{ id: 'child', config: { rechunk: 'false' } }] },
    {
      id: 'mine',
      templates: [{ id: 'child', config: { rechunk_rules: false } }],
    },
    { id: 'mine', templates: [{ id: 'child', config: {} }] },
  ]
  t.mock.method(globalThis, 'fetch', async (input: string) => {
    assert.equal(
      new URL(input).pathname,
      '/api/v1/compilation-template-groups/mine',
    )
    return Response.json({ code: 0, data: replies.shift() })
  })
  for (let i = 0; i < 6; i++)
    await assert.rejects(compilationAPI.group('mine'), APIError)
  assert.deepEqual((await compilationAPI.group('mine')).templates, [
    { id: 'child', config: {} },
  ])
})

test('invalid grouping options never reach the network or fall back to defaults', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ code: 0, data: {} }),
  )
  for (const config of [
    { rechunk: 1 },
    { rechunk: 'false' },
    { rechunk_rules: null },
    { rechunk_rules: ['bad'] },
  ]) {
    await assert.rejects(
      compilationAPI.saveGroup({
        name: 'Atlas',
        templates: [{ kind: 'timeline', config }],
      }),
      APIError,
    )
  }
  assert.equal(fetch.mock.callCount(), 0)
})

test('file versions encode the workspace file ID once and never retry a retired route', async (t) => {
  const calls: string[] = []
  t.mock.method(globalThis, 'fetch', async (input: string) => {
    calls.push(new URL(input).pathname)
    return Response.json({ code: 404, message: 'unavailable' }, { status: 404 })
  })
  assert.throws(() => compilationAPI.versions('a/b'), APIError)
  await assert.rejects(compilationAPI.versions('a b?#'), APIError)
  assert.deepEqual(calls, ['/api/v1/workspace-files/a%20b%3F%23/versions'])
})

test('tree writes reject obsolete, invalid or lossy grouping controls before transport', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('unexpected network')
  })
  for (const raptor of [
    { tree_order: 4 },
    { threshold: 0.5 },
    { clustering_method: 'gmm' },
    { tree_builder: 'psi' },
    { ext: {} },
    { max_token: 511 },
    { max_token: 2049 },
    { max_token: 512.5 },
    { max_token: '512' },
    { max_errors: 0 },
    { clustering_threshold: false },
    { clustering_threshold: -0.1 },
    { clustering_ratio: 1.01 },
    { clustering_ratio: NaN },
    { clustering_ratio: null },
    { prompt: '  ' },
    { rechunk: 'true' },
    null,
  ]) {
    await assert.rejects(
      compilationAPI.saveGroup({
        name: 'Review',
        templates: [{ kind: 'tree', name: 'Summary', config: { raptor } }],
      }),
      APIError,
    )
  }
  assert.equal(fetch.mock.callCount(), 0)
})

/** Run against an isolated acceptance dataset containing the wiki, document and skill fixtures. */
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { apiClient, APIError } from '../src/api/client'
import { knowledgeRestConfig } from '../src/api/knowledge-config'

const base = process.env.DATASET_ACCEPTANCE_BASE
const token = process.env.DATASET_ACCEPTANCE_TOKEN
const [dataset, foreign] = JSON.parse(
  process.env.DATASET_ACCEPTANCE_IDS || '[]',
) as string[]
const doc = process.env.DATASET_ACCEPTANCE_DOC
assert.ok(base && token && dataset && foreign && doc && dataset !== foreign)
knowledgeRestConfig.baseURL = base + '/api'
apiClient.setAuthToken(token)
const { compilationAPI: api } = await import('../src/api/knowledge-compilation')

const groupIds = JSON.parse(
  process.env.COMPILATION_ACCEPTANCE_GROUPS ?? '[]',
) as string[]
assert.ok(groupIds.length > 100)
const listed = await api.groups()
const expected = new Set(groupIds)
assert.equal(listed.groups.length, listed.total)
assert.deepEqual(
  listed.groups
    .filter(({ id }) => expected.has(id))
    .map(({ id }) => id)
    .sort(),
  groupIds.sort(),
)

const builtins = await api.templates()
const wiki = builtins.find((item) => item.id === 'wiki')
assert.ok(wiki)
assert.equal(wiki.kind, 'wiki')
assert.equal(wiki.config.kind, 'wiki')
const changes = await api.sourceChanges(dataset)
assert.deepEqual(changes.involved_doc_ids, [doc])
assert.equal(changes.removed, 0)
for (const kind of ['graph', 'mindmap', 'timeline', 'tree'] as const) {
  const other = await api.sourceChanges(dataset, kind)
  assert.deepEqual(other.involved_doc_ids, [])
  assert.equal(other.removed, 0)
}
await assert.rejects(api.sourceChanges(foreign, 'graph'), APIError)
const layouts = await api.wikiPresets()
const engineering = layouts.find((item) => item.id === 'engineering')
assert.ok(engineering?.example && engineering.instruction)
assert.ok(layouts.some((item) => item.id === 'brand'))
const wikiConfig = {
  ...wiki.config,
  example: engineering.example,
  instruction:
    engineering.instruction + '\n\nKeep captions near the original links.',
  global_rules: 'Keep product identifiers',
}
const wikiGroup = await api.saveGroup({
  name: 'wiki-' + randomUUID(),
  templates: [{ ...wiki, config: wikiConfig }],
})
try {
  const stored = (await api.groups()).groups.find(
    (item) => item.id === wikiGroup.id,
  )
  assert.equal(stored?.scope, 'dataset')
  assert.deepEqual(stored.templates[0]?.config, wikiConfig)
  const changed = { ...wikiConfig, global_rules: 'Keep explicit citations' }
  await api.saveGroup({
    ...stored,
    description: 'Project guide',
    templates: [
      { ...stored.templates[0], name: 'Project Wiki', config: changed },
    ],
  })
  const renamed = (await api.groups()).groups.find(
    (item) => item.id === stored.id,
  )
  assert.equal(renamed?.description, 'Project guide')
  assert.equal(renamed?.templates[0].id, stored.templates[0].id)
  assert.equal(renamed?.templates[0].name, 'Project Wiki')
  assert.deepEqual(renamed?.templates[0].config, changed)
} finally {
  await api.removeGroup(wikiGroup.id)
}
const template = builtins.find((item) => item.kind === 'timeline')
assert.ok(template)
for (const builtin of builtins) {
  if (
    [
      'knowledge_graph',
      'mind_map',
      'page_index',
      'timeline',
      'session_graph',
      'session_essence',
    ].includes(builtin.kind)
  ) {
    assert.equal(typeof builtin.config.rechunk_rules, 'string')
    assert.ok(builtin.config.rechunk_rules)
  }
  assert.ok(!builtin.config.rechunk)
}
const enabled = {
  ...template.config,
  rechunk: true,
  rechunk_rules: 'Keep dates together.\n\nSplit at the next event.',
}
const conversation = ['session_graph', 'session_essence'].map((kind) => {
  const match = builtins.find((item) => item.kind === kind)
  assert.ok(match)
  assert.equal(match.config.kind, 'knowledge_graph')
  return match
})
const group = await api.saveGroup({
  name: 'timeline-' + randomUUID(),
  templates: [{ ...template, config: enabled }, ...conversation],
})
assert.ok(group.id)
try {
  assert.equal(group.scope, 'file')
  const read = (await api.groups()).groups.find((item) => item.id === group.id)
  assert.equal(read?.templates[0]?.kind, 'timeline')
  assert.deepEqual(read.templates[0].config, enabled)
  for (const item of conversation) {
    const saved = read?.templates.find((value) => value.kind === item.kind)
    assert.deepEqual(saved?.config, item.config)
  }
  const tree = builtins.find((item) => item.kind === 'tree')
  assert.ok(tree)
  const defaults = tree.config.raptor as Record<string, unknown>
  assert.equal(defaults.clustering_threshold, 0.3)
  assert.equal(defaults.clustering_ratio, 0.5)
  assert.equal(defaults.max_token, 512)
  assert.equal(Object.hasOwn(defaults, 'tree_order'), false)
  const timeline = read.templates[0]
  const treeName = 'Summary-' + randomUUID()
  const timelineName = 'History-' + randomUUID()
  const saved = await api.saveGroup({
    ...read,
    templates: [
      {
        kind: tree.kind,
        config: {
          ...tree.config,
          raptor: {
            ...(tree.config.raptor as Record<string, unknown>),
            clustering_threshold: 0,
            clustering_ratio: 1,
            max_token: 1024,
          },
        },
        name: treeName,
      },
      {
        ...timeline,
        display_name: timelineName,
        config: { ...enabled, rechunk: false, rechunk_rules: '' },
      },
    ],
  })
  const after = (await api.groups()).groups.find((item) => item.id === group.id)
  assert.ok(after)
  assert.equal(after.templates.length, 2)
  const retained = after.templates.find((item) => item.id === timeline.id)
  assert.equal(retained?.name, timelineName)
  assert.deepEqual(retained.config, {
    ...enabled,
    rechunk: false,
    rechunk_rules: '',
  })
  const added = after.templates.find((item) => item.kind === 'tree')
  assert.ok(added?.id)
  assert.equal(added.name, treeName)
  const options = added.config.raptor as Record<string, unknown>
  assert.equal(options.clustering_threshold, 0)
  assert.equal(options.clustering_ratio, 1)
  assert.equal(options.max_token, 1024)
  assert.equal(Object.hasOwn(options, 'tree_order'), false)
  assert.notEqual(added.id, tree.id)
  assert.ok(!read.templates.some((item) => item.id === added.id))
  assert.deepEqual(after.templates, saved.templates)
} finally {
  await api.removeGroup(group.id)
}
assert.equal(
  (await api.groups()).groups.some((item) => item.id === group.id),
  false,
)
const articles = await api.articles(dataset, 1)
const topic = process.env.DATASET_ACCEPTANCE_TOPIC
assert.equal(articles.total, topic ? 3 : 1)
const first = articles.items.find(
  (item) => item.page_type === 'topic' && item.slug === 'apple',
)
assert.ok(first)
assert.equal(first.slug, 'apple')
const page = await api.article(dataset, first)
assert.ok(page?.id)
if (topic) {
  const topics = await api.artifactTopics(dataset, { page: 1, page_size: 100 })
  assert.deepEqual(topics, {
    total: 1,
    items: [{ topic, title: 'Apple', slug: 'apple', page_count: 3 }],
  })
  const scoped = await api.articles(dataset, 1, topic)
  assert.equal(scoped.total, 3)
  assert.equal(topics.items[0]?.page_count, scoped.total)
  assert.deepEqual(scoped.items.map((item) => item.page_type).sort(), [
    'concept',
    'entity',
    'topic',
  ])
  assert.ok(scoped.items.some((item) => item.slug === first.slug))
  assert.ok(scoped.items.every((item) => item.topic === topic))
  assert.equal(page.topic, topic)
  assert.equal(
    (await api.articles(dataset, 1, 'missing-' + randomUUID())).total,
    0,
  )
  await assert.rejects(
    api.artifactTopics(foreign, { page: 1, page_size: 100 }),
    (error: unknown) =>
      error instanceof APIError && [403, 404].includes(error.status),
  )
}
const navigation = await api.navigation(dataset)
const orchard = navigation.items.find((item) => item.name === 'navc_apple')
assert.equal(orchard?.description, 'Orchard')
assert.equal(orchard.parent_kwd, 'root')
assert.equal(orchard.doc_count, 1)
const children = await api.navigationChildren(dataset, orchard.name)
const source = children.items.find(
  (item) => item.type === 'doc' && item.doc_id === doc,
)
assert.equal(source?.description, 'Apple trees')
assert.ok(source.name)
assert.equal(source.parent_kwd, orchard.name)
await assert.rejects(
  api.navigation(foreign),
  (error: unknown) =>
    error instanceof APIError && [403, 404].includes(error.status),
)
const hits = await api.search(dataset, 'apple')
assert.equal(hits.items[0]?.slug_kwd, 'topic/apple')
assert.ok(Number.isFinite(hits.items[0]?.score))
const summary = hits.items.find((item) => item.compile_kwd === 'essence')
assert.equal(summary?.title, 'Summary')
assert.equal(summary?.doc_id, doc)
assert.deepEqual(summary?.source_chunk_ids, ['session-source'])
assert.ok(
  summary.content.length > 4096 && summary.content.endsWith('End of synopsis'),
)
assert.ok(Number.isFinite(summary.score))
const graph = await api.graph(dataset)
assert.ok(graph.entities.length)
assert.deepEqual(graph.relations, [
  { from_type: 'concept', from: 'earth', to_type: 'entity', to: 'earth' },
])
const text = '## Apple\n\nFresh body'
const edited = await api.update(dataset, first, text, 'Add the fresh body')
assert.equal(edited?.content_md_rendered, text)
assert.equal((await api.article(dataset, first))?.content_md_rendered, text)
assert.ok((await api.versions(page.id)).length)
const articleKey = first.page_type + '/' + first.slug
const history = await api.revisions(dataset, articleKey, 1)
assert.equal(history.commits[0]?.comments, 'Add the fresh body')
const detail = await api.revision(dataset, articleKey, history.commits[0].id)
assert.equal(detail.content_after, text)
assert.match(detail.diff, /\+Fresh body/)
await assert.rejects(
  api.revision(foreign, articleKey, detail.id),
  (error: unknown) =>
    error instanceof APIError && [403, 404].includes(error.status),
)
const key = (await api.skills(dataset))?.tree[0]?.kwd
assert.ok(key)
assert.ok((await api.skill(dataset, key))?.content_md)
assert.deepEqual(
  (await api.skills(dataset, undefined, key)).tree.map((node) => node.kwd),
  [key],
)
assert.equal((await api.skills(dataset, undefined, key + '-absent')).total, 0)
await assert.rejects(
  api.search(foreign, 'apple'),
  (error: unknown) =>
    error instanceof APIError && [403, 404].includes(error.status),
)
console.log('compilation Web acceptance')

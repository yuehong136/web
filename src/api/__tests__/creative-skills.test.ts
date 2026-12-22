import assert from 'node:assert/strict'
import test from 'node:test'
import {
  edition,
  skillPackage,
  skillShelf,
  type SkillEdition,
} from '@/api/creative-recipes'
import { studioSkills } from '@/api/creative-skills'
import { APIError } from '@/api/client'

const id = '1'.repeat(32),
  series = '2'.repeat(32),
  key = '3'.repeat(32)
const body: SkillEdition = {
  visibility: 'private',
  model_id: null,
  package: {
    schema_version: 'cairvo-skill/1',
    title: 'Drift',
    recipe: {
      tool: 'camera/1',
      points: [
        { at: 0, x: 40, y: 600, zoom: 130 },
        { at: 10000, x: 910, y: 600, zoom: 130 },
      ],
    },
  },
}
const card = {
  ...body,
  id,
  series_id: series,
  number: 2,
  mine: true,
  binding: null,
  created_at: '2026-12-21T00:58:02Z',
}
const page = {
  items: [card],
  next: null,
  evidence: { [id]: { completed: 3, projects: 2, last: card.created_at } },
  builtins: { drift: body.package.recipe },
  can_share: true,
  needs_binding: [],
}
const reply = (data: unknown) =>
  new Response(JSON.stringify({ code: 0, message: '', data }), {
    headers: { 'Content-Type': 'application/json' },
  })

test('a skill package is versioned and cannot carry access, hidden assets or installation hooks', () => {
  assert.equal(skillShelf.parse(page).evidence[id].projects, 2)
  assert.equal(skillPackage.safeParse(body.package).success, true)
  for (const value of [
    { model_id: id },
    { authorization: 'allow' },
    { project_id: series },
    { script: 'sample' },
    { schema_version: 'cairvo-skill/2' },
    { recipe: { ...body.package.recipe, source_id: id } },
    { recipe: { tool: 'title/1', patterns: ['{text}{text}'] } },
    { recipe: { tool: 'camera/1', points: [] } },
  ])
    assert.equal(
      skillPackage.safeParse({ ...body.package, ...value }).success,
      false,
    )
  assert.equal(edition.safeParse({ ...body, model_id: id }).success, false)
  assert.equal(
    edition.safeParse({
      ...body,
      package: { ...body.package, recipe: { tool: 'ideas/1', guide: 'test' } },
    }).success,
    false,
  )
})
test('edit the exact edition and keep the series stable when retiring', async (t) => {
  const urls: string[] = [],
    headers: Headers[] = [],
    posts: unknown[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    urls.push(new URL(url).pathname)
    headers.push(new Headers(init.headers))
    posts.push(init.body ? JSON.parse(String(init.body)) : null)
    return reply(init.method === 'GET' ? page : card)
  })
  const item = (await studioSkills.list(null)).items[0]
  await studioSkills.put(body, key)
  await studioSkills.put(body, key, item)
  await studioSkills.retire(item, key)
  assert.deepEqual(
    urls.map((u) => u.split('/creative/')[1]),
    [
      'skills',
      'skills',
      'skills/' + series + '/editions',
      'skills/' + series + '/retire',
    ],
  )
  assert.equal(headers[1].has('If-Match'), false)
  assert.equal(headers[2].get('If-Match'), '"' + id + '"')
  assert.equal(headers[3].get('Idempotency-Key'), key)
  assert.deepEqual(posts, [null, body, body, {}])
  await assert.rejects(studioSkills.history('../bad', null), APIError)
  await assert.rejects(
    studioSkills.quote(
      id,
      {
        revision_id: id,
        target_id: series,
        language: 'en',
        start: 0,
        end: 5,
        frame: 0,
        model_id: null,
        skill: {
          source: 'push',
          controls: { mirror: false, reverse: false, strength: 100 },
          value: '',
        },
      },
      key,
    ),
    APIError,
  )
})

const probe = {
  revision_id: id,
  model_id: key,
  target_id: series,
  tool: 'choreo/1' as const,
  start: 5,
  end: 64,
}
const estimate = {
  ...probe,
  route: 'ideas',
  provider: 'OpenAI',
  instance: 'QA',
  model: 'test',
  size: [1280, 720],
  seconds: 0,
  cost: {
    calls: 1,
    basis: 'metered',
    currency: 'USD',
    source: 'litellm',
    amount_micros: null,
  },
}

test('check the placement and recipient before a trial without transferring instructions or spending authority', async (t) => {
  const paths: string[] = []
  const spy = t.mock.method(
    globalThis,
    'fetch',
    async (url: string, init: RequestInit) => {
      paths.push(new URL(url).pathname)
      assert.deepEqual(JSON.parse(String(init.body)), probe)
      assert.equal(new Headers(init.headers).get('If-Match'), '"' + id + '"')
      assert.equal(init.cache, 'no-store')
      return reply(estimate)
    },
  )
  assert.deepEqual(await studioSkills.inspect(id, probe), estimate)
  assert.equal(paths[0].endsWith('/projects/' + id + '/skill-check'), true)
  const extra = { ...probe, guide: 'fixed' }
  await assert.rejects(studioSkills.inspect(id, extra), APIError)
  assert.equal(spy.mock.callCount(), 1)
})
test('reject model estimates with unexpected routes, charges or bindings', async (t) => {
  let response: unknown
  t.mock.method(globalThis, 'fetch', async () => reply(response))
  for (const invalid of [
    { route: 'whole' },
    { model_id: series },
    { target_id: id },
    { cost: { ...estimate.cost, calls: 0 } },
    { cost: { ...estimate.cost, basis: 'local' } },
  ]) {
    response = { ...estimate, ...invalid }
    await assert.rejects(studioSkills.inspect(id, probe), APIError)
  }
})

test('source readback binds project receipts to the original skill and rejects private team data', async (t) => {
  let response: unknown
  const paths: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    paths.push(new URL(url).pathname.split('/creative/')[1])
    return reply(response)
  })
  const stamp = {
    id,
    series_id: series,
    number: 2,
    tool: 'camera/1' as const,
    title: card.package.title,
  }
  const latest = { ...card, id: key, number: 3, visibility: 'retired' }
  response = { selected: card, latest, evidence: page.evidence }
  assert.equal((await studioSkills.source(stamp)).latest.number, 3)
  assert.deepEqual(paths, ['skills/' + series + '/editions/' + id])
  for (const change of [
    { id: key },
    { series_id: key },
    { title: 'Other' },
    { number: 3 },
    { tool: 'title/1' as const },
  ]) {
    await assert.rejects(studioSkills.source({ ...stamp, ...change }), APIError)
  }
  const shared = { ...card, mine: false, visibility: 'team' }
  response = { latest: shared, selected: shared, evidence: {} }
  assert.equal((await studioSkills.source(stamp)).selected.mine, false)
  for (const change of [
    { visibility: 'private' },
    { binding: { id, name: 'hidden', provider: 'test', instance: 'test' } },
    { id: key, number: 3 },
  ]) {
    response = {
      latest: { ...shared, ...change },
      selected: shared,
      evidence: {},
    }
    await assert.rejects(studioSkills.source(stamp), APIError)
  }
})

test('transfer requires one identical active, owner-controlled and model-free edition', async (t) => {
  let response: unknown
  const paths: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(init.method, 'GET')
    paths.push(new URL(url).pathname.split('/creative/')[1])
    return reply(response)
  })
  const read = () => studioSkills.transferable(series, id)
  response = { selected: card, latest: card, evidence: {} }
  const result = await read()
  assert.equal(result.id, id)
  assert.deepEqual(result.package, body.package)
  assert.deepEqual(paths, ['skills/' + series + '/editions/' + id])
  for (const change of [
    { id: key },
    { series_id: key },
    { visibility: 'retired' },
    { visibility: 'team', mine: false },
    { binding: { id, provider: 'Test', name: 'Text', instance: 'Own' } },
    {
      package: {
        ...card.package,
        recipe: { tool: 'ideas/1', guide: 'Draft ideas' },
      },
    },
  ]) {
    const invalid = { ...card, ...change }
    response = { selected: invalid, latest: invalid, evidence: {} }
    await assert.rejects(read, APIError)
  }
  for (const delta of [
    { id: key, number: 3 },
    { package: { ...body.package, title: 'Other' } },
    {
      package: {
        ...body.package,
        recipe: { tool: 'title/1', patterns: ['「{text}」'] },
      },
    },
    { visibility: 'retired' },
  ]) {
    response = { selected: card, latest: { ...card, ...delta }, evidence: {} }
    await assert.rejects(read, APIError)
  }
})

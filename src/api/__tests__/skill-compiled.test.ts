import test from 'node:test'
import assert from 'node:assert/strict'
import { APIError } from '@/api/client'
import {
  compiledDesk,
  compiledMethods,
  compiledDraft,
} from '@/api/compiled-methods'
import {
  methodSearch,
  methodUse,
  methodPreview,
} from '@/api/skill-use-contract'
import {
  id,
  proof,
  origin,
  citation,
  draft,
  pin,
  active,
  desk,
} from '@/api/__tests__/helpers/compiled-desk'
test('a release must match its build, review, version, original fragments and private dataset', () => {
  assert.ok(compiledDesk.parse(desk))
  for (const item of [
    { proof: '4'.repeat(64) },
    { version_id: id('4') },
    { build: id('5') },
    { pin: { ...pin, space_id: id('a') } },
    { pin: null },
    { version: 2 },
    { citations: [] },
    { examples: { ...active.examples, checks: [false] } },
    { changed: [0] },
    {
      citations: [
        { ...citation, source: { ...citation.source, document: id('2') } },
      ],
    },
  ]) {
    assert.equal(
      compiledDesk.safeParse({ ...desk, active: { ...active, ...item } })
        .success,
      false,
    )
  }
  assert.equal(
    compiledDesk.safeParse({
      ...desk,
      source: { ...desk.source, current: false },
    }).success,
    false,
  )
  assert.ok(
    compiledDesk.parse({
      ...desk,
      active: { ...active, build: id('1'), status: 'outdated', pin: null },
    }),
  )
  for (const value of ['', '0', '481', '5.2'])
    assert.equal(
      compiledDraft.safeParse({
        ...draft,
        checks: [{ ...draft.checks[0], value }],
      }).success,
      false,
    )
})
test('a derived method only supports explicit use with no hidden resources', () => {
  const search = {
    provider: 'knowledge',
    host: 'chat',
    offset: 0,
    implicit: false,
    space_id: origin.dataset,
    query: '星引',
  }
  assert.ok(methodSearch.parse(search))
  for (const patch of [{ space_id: undefined }, { implicit: true }])
    assert.equal(methodSearch.safeParse({ ...search, ...patch }).success, false)
  assert.ok(methodUse.parse({ pin, files: [], implicit: false }))
  assert.equal(
    methodUse.safeParse({ pin, files: [], implicit: true }).success,
    false,
  )
  assert.equal(
    methodUse.safeParse({
      pin,
      files: ['references/proof.md'],
      implicit: false,
    }).success,
    false,
  )
  const show = {
    host: 'agent',
    pin,
    compiled_node: origin.node,
    name: '岚',
    description: '片名',
    automatic: false,
    can_render: false,
    context: {
      name: '岚',
      version: '1',
      instructions: 'rules',
      references: [],
    },
    resources: [{ path: 'SKILL.md', size: 5, readable: false }],
  }
  assert.ok(methodPreview.parse(show))
  for (const p of [
    { automatic: true },
    { compiled_node: undefined },
    { resources: [] },
    { can_render: true },
  ])
    assert.equal(methodPreview.safeParse({ ...show, ...p }).success, false)
})
test('evidence requests keep queries out of URLs and reject swapped datasets, results and snapshots', async (t) => {
  let response: unknown = desk
  const url0 = `/api/v1/datasets/${origin.dataset}/compiled-methods/${origin.node}`
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    const u = new URL(url)
    if (u.pathname.includes('/sources/')) {
      assert.equal(init.method, 'POST')
      assert.equal(u.search, '')
      assert.equal(JSON.parse(String(init.body)).query, '片名')
    } else assert.equal(u.pathname, url0)
    return Response.json({ data: response, code: 0, message: '' })
  })
  assert.deepEqual(await compiledMethods.get(origin), desk)
  response = { ...desk, source: { ...desk.source, id: id('1') } }
  await assert.rejects(compiledMethods.get(origin), APIError)
  response = { source: proof, items: [citation], more: false }
  const read = (doc: string, hash: string) =>
    compiledMethods.fragments(origin, doc, hash, 1, '片名')
  await assert.rejects(read(id('e'), proof), APIError)
  await assert.rejects(
    read(id('d'), '1'.repeat(64)),
    (e: unknown) => e instanceof APIError && e.status === 409,
  )
  assert.deepEqual((await read(id('d'), proof)).items, [citation])
})

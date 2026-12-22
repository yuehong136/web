import assert from 'node:assert/strict'
import test from 'node:test'
import { skillUse } from '@/api/skill-use'
import { getMethodOptions } from '@/api/skill-options'
import { APIError } from '@/api/client'
import { methodUse, uses, type MethodRequest } from '@/api/skill-use-contract'

const id = (c: string) => c.repeat(32)
const address = {
  provider: 'assets',
  space_id: id('a'),
  skill_id: id('b'),
} as const
const pin = {
  ...address,
  version_id: id('c'),
  version: '1.0.0',
  digest: 'f'.repeat(64),
}
const files = ['references/mark.md']
const request: MethodRequest = {
  host: 'agent',
  address,
  expected: pin,
  implicit: false,
  files,
}
const use = { pin, implicit: false, files }
const shown = {
  host: 'agent',
  pin,
  can_render: false,
  name: 'lan',
  description: '',
  automatic: false,
  resources: [{ path: files[0], size: 4, readable: true }],
  context: {
    name: 'lan',
    version: pin.version,
    instructions: 'Always keep the compass.',
    references: [{ path: files[0], text: 'blue' }],
  },
}
const reply = (data: unknown) => Response.json({ code: 0, message: '', data })
test('a reference cannot add commands, duplicate files, extra access or a different provider', () => {
  assert.ok(methodUse.parse(use))
  for (const patch of [
    { run: true },
    { files: [...files, ...files] },
    { files: ['scripts/run.py'] },
    { files: ['references/../notes.md'] },
    { pin: { ...pin, provider: 'studio' } },
    { pin: { ...pin, space_id: 'builtin' } },
  ]) {
    assert.equal(methodUse.safeParse({ ...use, ...patch }).success, false)
  }
  assert.equal(uses.safeParse([use, { ...use, implicit: true }]).success, false)
})
test('preview is bound to the requested project host, explicit files, exact edition and invocation policy', async (t) => {
  let response: unknown = shown
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(new URL(url).pathname, '/api/v1/skill-use/preview')
    assert.equal(
      JSON.parse(String(init.body)).address.skill_id,
      address.skill_id,
    )
    return reply(response)
  })
  assert.deepEqual(await skillUse.preview(request), shown)
  await assert.rejects(
    skillUse.preview({ ...request, implicit: true }),
    APIError,
  )
  for (const patch of [
    { pin: { ...pin, skill_id: id('d') } },
    { pin: { ...pin, digest: '0'.repeat(64) } },
    { host: 'studio' },
    { resources: [] },
    { can_render: true },
    { context: { ...shown.context, version: 'old' } },
    { context: { ...shown.context, references: [] } },
  ]) {
    response = { ...shown, ...patch }
    await assert.rejects(skillUse.preview(request), APIError)
  }
})
test('discovery cannot mix an unauthorized space or replay the current page', async (t) => {
  let response: unknown
  t.mock.method(globalThis, 'fetch', async () => reply(response))
  const search = {
    host: 'agent' as const,
    provider: address.provider,
    space_id: address.space_id,
    query: '',
    implicit: false,
    offset: 10,
  }
  const items = [
    {
      address,
      space: 'A',
      name: 'Lan',
      version: null,
      description: '',
      tool: null,
    },
  ]
  response = { items, next: 20 }
  assert.deepEqual((await skillUse.discover(search)).items, items)
  response = { items, next: 10 }
  await assert.rejects(skillUse.discover(search), APIError)
  response = { items, next: null }
  await assert.rejects(
    skillUse.discover({ ...search, space_id: id('e') }),
    APIError,
  )
})

test('the composer reads only available skills and rejects malformed options', async (t) => {
  const options = {
    enabled: true,
    activation: false,
    suggest: false,
    studio: true,
    spaces: [{ id: address.space_id, name: 'Lan', provider: address.provider }],
  }
  let response: unknown = options
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(new URL(url).pathname, '/api/v1/skill-use/options')
    assert.equal(init.method, 'GET')
    assert.equal(init.body, undefined)
    return reply(response)
  })
  assert.deepEqual(await getMethodOptions(), options)
  for (const patch of [
    { activation: 'true' },
    { spaces: [{ ...options.spaces[0], id: 'unscoped' }] },
    { spaces: [{ ...options.spaces[0], provider: 'studio' }] },
    { instructions: 'unexpected' },
  ]) {
    response = { ...options, ...patch }
    await assert.rejects(getMethodOptions(), APIError)
  }
})

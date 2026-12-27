import assert from 'node:assert/strict'
import test from 'node:test'
import {
  importFailures,
  pastedServers,
  readMCPFiles,
} from '../mcp-import-files'

const first = { type: 'sse', url: 'https://example.test/a' }
const last = {
  type: 'streamable-http',
  url: 'https://example.test/b',
  headers: { Authorization: 'Bearer ${authorization_token}' },
  authorization_token: 'fixture',
  tool_configuration: { echo: { enabled: false } },
  variables: { region: 'north' },
}
function file(content: unknown, name = 'servers.json', type = '') {
  return { name, type, text: async () => JSON.stringify(content) }
}

test('JSON by suffix or media type merges in selection order and skips other files', async () => {
  const selection = await readMCPFiles([
    file({ mcpServers: { z: first, a: first } }, 'first.JSON'),
    file('ignored', 'readme.txt', 'text/plain'),
    file({ mcpServers: { z: last } }, 'settings', 'application/json'),
  ])
  assert.deepEqual(selection, {
    state: 'ready',
    servers: { z: last, a: first },
    files: 2,
    skipped: 1,
    replaced: 1,
  })
})

test('wrapped maps and exported maps preserve unusual names without modifying prototypes', async () => {
  const map = Object.fromEntries(
    ['__proto__', 'constructor', 'mcpServers', 'url'].map((name) => [
      name,
      first,
    ]),
  )
  for (const content of [map, { mcpServers: map }]) {
    const parsed = await readMCPFiles([file(content)])
    assert.equal(parsed.state, 'ready')
    assert.deepEqual(parsed.servers, map)
    assert.equal(Object.getPrototypeOf(parsed.servers), Object.prototype)
    assert.deepEqual(pastedServers(JSON.stringify(content)), map)
  }
  assert.throws(() => pastedServers('{}'))
  assert.throws(() => pastedServers('[]'))
})

test('no matches, a rejected read or an invalid server prevents the entire submission', async () => {
  for (const inputs of [[], [file(null, 'notes.md')]]) {
    assert.deepEqual(await readMCPFiles(inputs), {
      state: 'error',
      reason: 'noJson',
    })
  }
  const good = file({ z: first })
  for (const wrong of [
    undefined,
    null,
    {},
    [],
    { mcpServers: [] },
    { mcpServers: {} },
    { mcpServers: { '': first } },
    { a: [] },
    { a: { url: first.url } },
    { a: { type: 'sse', url: 'invalid' } },
    { a: { ...first, url: 'file:///private' } },
    { a: { ...first, type: 'stdio' } },
    { a: { ...first, name: 4 } },
    { a: { ...first, authorization_token: null } },
    { a: { ...first, headers: { bad: 1 } } },
    { a: { ...first, tool_configuration: [] } },
    { a: { ...first, variables: 'invalid' } },
  ]) {
    assert.deepEqual(
      await readMCPFiles([good, file(wrong, 'broken.json'), good]),
      {
        state: 'error',
        reason: 'invalidConfig',
        file: 'broken.json',
      },
    )
  }
  const broken = {
    name: 'broken.json',
    type: '',
    text: async () => '{ "private-field":',
  }
  assert.deepEqual(await readMCPFiles([broken]), {
    state: 'error',
    reason: 'invalidConfig',
    file: 'broken.json',
  })
  const unreadable = {
    ...broken,
    text: async (): Promise<string> => {
      throw Error('private-field')
    },
  }
  assert.deepEqual(await readMCPFiles([good, unreadable]), {
    state: 'error',
    reason: 'readFailed',
    file: 'broken.json',
  })
})

test('cancelling an old selection prevents further reads', async () => {
  const pending = Promise.withResolvers<string>()
  const controller = new AbortController()
  let nextRead = false
  const chosen = file({ a: first })
  const reading = readMCPFiles(
    [
      { ...chosen, text: () => pending.promise },
      {
        ...chosen,
        text: async () => {
          nextRead = true
          return '{}'
        },
      },
    ],
    controller.signal,
  )
  controller.abort()
  pending.resolve(await chosen.text())
  await assert.rejects(reading, { name: 'AbortError' })
  assert.equal(nextRead, false)
})

test('receipts match original names, reject contradictions, and preserve user order on failure', () => {
  const servers = { z: first, a: last }
  const z = { server: 'z', success: false, error_code: 'MCP_DNS_FAILED' }
  const a = { server: 'a', success: false }
  assert.deepEqual(importFailures(servers, [a, z]), [
    { name: 'z', code: z.error_code },
    { name: 'a', code: undefined },
  ])
  assert.deepEqual(
    importFailures(servers, [a, { server: 'z_0', success: true }]),
    [{ name: 'a', code: undefined }],
  )
  for (const entries of [
    [a],
    [a, a],
    [a, { server: 'other', success: true }],
    [a, { server: 'z_0', success: false }],
  ]) {
    assert.equal(importFailures(servers, entries), undefined)
  }
})

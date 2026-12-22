import assert from 'node:assert/strict'
import test from 'node:test'
import { apiClient, APIError } from '../client'
import { importPreview, choosePackage, skillImports } from '../skill-import'
import {
  blocked,
  digest,
  id,
  input,
  operation,
  preview,
  receipt,
  review,
  revision,
  root,
} from './helpers/skill-import'

const invalid = (e: unknown) =>
  e instanceof APIError && e.code === 'INVALID_SKILL_RESPONSE'
const response = (data: unknown, status = 200) =>
  new Response(JSON.stringify({ code: 0, message: 'ok', data }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
const unselected = { ...preview, review: null, selected: null }

test('import receipts must account for every byte, root, finding and file', () => {
  for (const item of [unselected, preview, blocked])
    assert.deepEqual(importPreview.parse(item), item)
  for (const item of [
    { ...preview, selected: 'other' },
    { ...unselected, choices: preview.choices.slice(0, 1) },
    { ...preview, choices: [preview.choices[0], preview.choices[0]] },
    { ...preview, choices: [{ path: root, files: 1, bytes: 5 }] },
    { ...preview, revision: 'f'.repeat(40) },
    { ...preview, repository: 'org/..' },
    {
      ...preview,
      review: {
        ...review,
        files: [{ path: '../SKILL.md', size: 4, sha256: digest }],
      },
    },
    {
      ...preview,
      review: {
        ...review,
        inspection: { ...review.inspection, license_file: 'gone.md' },
      },
    },
    {
      ...preview,
      review: {
        ...review,
        inspection: { ...review.inspection, decision: 'blocked' },
      },
    },
    {
      ...preview,
      review: {
        ...review,
        inspection: {
          ...review.inspection,
          decision: 'review',
          findings: [{ code: 'script', level: 'review', file: 'gone.py' }],
        },
      },
    },
  ])
    assert.equal(importPreview.safeParse(item).success, false)
})

test('a selection binds the repository and commit, replacing just the tree hint for a sibling', () => {
  const spec = {
    ...input.spec,
    locator: 'https://github.com/owner/skills/blob/main/skills/lan/SKILL.md',
  }
  const same = choosePackage({ ...input, spec }, preview, root)
  assert.deepEqual(same.spec, { ...spec, root, revision })
  assert.deepEqual(choosePackage(same, preview, 'skills/teal').spec, {
    ...input.spec,
    root: 'skills/teal',
    revision,
  })
  for (const patch of [
    { locator: 'owner/other' },
    { locator: 'https://skills.sh/owner/skills/lan' },
    { locator: 'owner/skills/tree/main/other' },
    { revision: 'a'.repeat(40) },
    { root: 'skills/other' },
    { version: '2.0.0' },
  ])
    assert.throws(
      () =>
        choosePackage({ ...input, spec: { ...spec, ...patch } }, preview, root),
      invalid,
    )
  assert.throws(() => choosePackage(input, preview, 'missing'), invalid)
  const catalog = {
    ...unselected,
    provider: 'skills.sh' as const,
    choices: [preview.choices[0], { path: 'more/lan', bytes: 4, files: 1 }],
  }
  const link = {
    spec: { ...spec, locator: 'https://skills.sh/owner/skills/lan' },
    files: [],
  }
  assert.equal(
    choosePackage(link, catalog, root).spec.locator,
    link.spec.locator,
  )
  assert.throws(
    () => choosePackage(link, { ...catalog, choices: preview.choices }, root),
    invalid,
  )
})

test('installing a reviewed version requires its exact receipt and never requests activation', async (t) => {
  const saved = globalThis.fetch
  apiClient.setAuthToken('isolated-skill-owner')
  t.after(() => {
    globalThis.fetch = saved
    apiClient.setAuthToken(null)
  })
  const calls: string[] = []
  globalThis.fetch = async (url, options) => {
    assert.ok(options?.body instanceof FormData)
    const body = JSON.parse(String(options.body.get('source')))
    const headers = new Headers(options.headers)
    assert.equal(headers.get('Authorization'), 'Bearer isolated-skill-owner')
    const path = String(url).split(
      '/api/v1/skill-assets/spaces/' + id + '/imports/',
    )[1]
    calls.push(path)
    assert.deepEqual(options.body.getAll('file'), [])
    if (path === 'preview') {
      assert.deepEqual(body, input.spec)
      return response(preview)
    }
    assert.equal(path, 'install')
    assert.equal(headers.get('Idempotency-Key'), 'one-attempt')
    assert.deepEqual(body, { ...input.spec, revision, root, expected: receipt })
    return response(operation, 202)
  }
  const report = await skillImports.preview(id, input)
  for (const item of [
    blocked,
    unselected,
    { ...preview, review: { ...review, conflict: true } },
  ]) {
    assert.throws(
      () => skillImports.install(id, input, item, 'no'),
      (e: unknown) => e instanceof APIError && e.status === 409,
    )
  }
  assert.deepEqual(
    await skillImports.install(id, input, report, 'one-attempt'),
    operation,
  )
  assert.deepEqual(calls, ['preview', 'install'])
})

test('a version detail never shows a different archived inspection', async (t) => {
  const saved = globalThis.fetch
  t.after(() => {
    globalThis.fetch = saved
  })
  const read = {
    version_id: id,
    digest,
    inspection: review.inspection,
    related: [],
  }
  globalThis.fetch = async () => response(read)
  assert.deepEqual(await skillImports.record(id, id, digest), read)
  await assert.rejects(skillImports.record(id, id, 'a'.repeat(64)), invalid)
  await assert.rejects(skillImports.record(id, 'b'.repeat(32), digest), invalid)
})

import { afterEach, expect, it, vi } from 'vitest'
import type { DialogApp } from '@/types/api'
import {
  depthStorageKey,
  hasKnowledgeSearch,
  readDepth,
  requestedDepth,
} from '../retrieval-depth'

const owner = {
  isAuthenticated: true,
  user: { id: 'viewer', tenant_id: 'org' },
  tenant: { id: 'team' },
}
const app = { id: 'shared', tenant_id: 'owner', status: '1' }
const key = depthStorageKey(owner, app)!

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  localStorage.removeItem(key)
})

it('scopes the preference to the signed-in reader, workspace, app and owner', () => {
  const viewer = { ...owner, user: { ...owner.user, id: 'another' } }
  const org = { ...owner, user: { ...owner.user, tenant_id: 'new' } }
  const team = { ...owner, tenant: { id: 'colleagues' } }
  localStorage.setItem(key, '4')
  expect(readDepth(key)).toBe(4)
  for (const next of [viewer, org, team])
    expect(readDepth(depthStorageKey(next, app))).toBeUndefined()
  for (const next of [
    { ...app, id: 'other' },
    { ...app, tenant_id: 'other' },
  ])
    expect(readDepth(depthStorageKey(owner, next))).toBeUndefined()
  expect(depthStorageKey(owner)).toBeUndefined()
  expect(depthStorageKey({ ...owner, user: null }, app)).toBeUndefined()
  expect(
    depthStorageKey({ ...owner, isAuthenticated: false }, app),
  ).toBeUndefined()
  expect(depthStorageKey(owner, { ...app, status: '0' })).toBeUndefined()
  expect(
    hasKnowledgeSearch({ ...app, status: '0', kb_ids: ['kb'] } as DialogApp, {
      kbIds: ['kb'],
      systemPrompt: 'Use {knowledge}',
    }),
  ).toBe(false)
})

it('reads canonical depths, distinguishes inherit and rejects corrupt data', () => {
  expect(readDepth(key)).toBeUndefined()
  for (const choice of [0, 1, 2, 3, 4]) {
    localStorage.setItem(key, String(choice))
    expect(readDepth(key)).toBe(choice)
  }
  localStorage.setItem(key, 'inherit')
  expect(readDepth(key)).toBeNull()
  for (const raw of [
    '',
    '01',
    ' 2',
    '2 ',
    '0.5',
    '5',
    '-1',
    'true',
    'null',
    'NaN',
    '{}',
  ]) {
    localStorage.setItem(key, raw)
    expect(readDepth(key)).toBeUndefined()
  }
})

it('keeps one-question search working without storage or a browser', () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new Error('Storage blocked')
  })
  expect(readDepth(key)).toBeUndefined()
  vi.stubGlobal('window', undefined)
  expect(readDepth(key)).toBeUndefined()
  expect(requestedDepth(true, false, 0, readDepth(key))).toBe(0)
})

it('keeps explicit queue snapshots ahead of pins and pins ahead of initial defaults', () => {
  expect(requestedDepth(true, true, undefined, 0)).toBe(0)
  expect(requestedDepth(true, false, undefined, 4)).toBe(4)
  expect(requestedDepth(true, undefined, undefined, null)).toBeUndefined()
  expect(requestedDepth(true, undefined, 0, 4)).toBe(0)
  expect(requestedDepth(true, false, null, 4)).toBeUndefined()
  expect(requestedDepth(true, undefined, undefined)).toBe(1)
  expect(requestedDepth(true, false, undefined)).toBeUndefined()
  expect(requestedDepth(false, true, 4, 3)).toBeUndefined()
})

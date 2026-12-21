import { describe, it, expect } from 'vitest'
import type { ContinuityIndex } from '@/api/creative-continuity'
import type { Choice } from '@/components/skill-use/model'
import { trialScope } from '../trial-model'
import { parseOrigin } from '../trial-location'
import { caps, data } from './studio-fixtures'

const camera: Choice = {
  name: 'push',
  tool: 'camera/1',
  use: {
    pin: {
      provider: 'studio',
      space_id: 'builtin',
      skill_id: 'push',
      version: '1',
      version_id: 'push',
      digest: 'a'.repeat(64),
    },
    files: [],
    implicit: false,
  },
}

describe('auditioning a skill from chat', () => {
  it('binds explicit choices and starts with at most three eligible placements and no other data', () => {
    const value = structuredClone(data)
    const doc = value.revision.document
    const first = doc.clips[0]
    doc.clips = Array.from({ length: 6 }, (_, i) => ({
      ...first,
      id: 'p' + i,
      locked: i === 0,
    }))
    const index: ContinuityIndex = {
      revision_id: value.revision.id,
      threads: [],
      blocks: ['locked', 'slate', null, null, null, null],
      groups: doc.clips.map((c, i) => ({
        index: i,
        stop: i + 1,
        start: i * c.frames,
        end: (i + 1) * c.frames,
        id: c.id,
        scripted: false,
      })),
    }
    const { scope, set } = trialScope({
      data: value,
      caps,
      index,
      host: 'agent',
      choices: [camera],
      language: 'zh',
    })
    expect(scope).toMatchObject({
      methods: { host: 'agent', uses: [camera.use] },
      fields: [],
      image_id: null,
      video_id: null,
      targets: ['p2', 'p3', 'p4'],
      references: [],
      arc: { auto_trial: true, samples: [] },
    })
    expect(set(scope, 'p0', 'edit')).toBeUndefined()
    expect(set(scope, 'p1', 'edit')).toBeUndefined()
    expect(set(scope, 'p2', 'reference')).toMatchObject({
      references: ['p2'],
      targets: ['p3', 'p4'],
    })
    expect(set(scope, 'unknown', 'reference')).toBeUndefined()
    const plain = trialScope({
      data: value,
      caps,
      index,
      language: 'zh',
      host: 'agent',
      choices: [{ ...camera, tool: undefined }],
    })
    expect(plain.scope.arc?.auto_trial).toBe(false)
  })
  it('accepts a non-authorizing address only, without a skill pin, text or a redirect', () => {
    const pid = 'a'.repeat(32),
      bid = 'b'.repeat(32),
      request = 'c'.repeat(32)
    const key = [pid, bid, request].join('.')
    expect(parseOrigin(key)).toEqual({ pid, bid, request })
    for (const value of [
      null,
      '',
      key + '/path',
      pid + '.' + bid,
      key + '.metadata',
      'https://site/' + key,
    ])
      expect(parseOrigin(value)).toBeUndefined()
  })
})

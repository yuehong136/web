import { describe, expect, it } from 'vitest'
import { rebaseEdits, sameContent } from '../rebase-edits'

describe('rebaseEdits', () => {
  const base = {
    name: 'Old',
    size: 512,
    config: { lang: 'zh', topics: ['a', 'b'] },
  }

  it('takes the newer version where nothing was edited', () => {
    const next = { ...base, name: 'New' }
    expect(rebaseEdits(structuredClone(base), base, next)).toBe(next)
  })

  it('keeps the edited values and updates the others, also inside objects', () => {
    const current = {
      ...base,
      size: 1024,
      config: { ...base.config, topics: ['a'] },
    }
    const next = {
      name: 'New',
      size: 256,
      config: { lang: 'en', topics: ['a', 'b', 'c'] },
    }
    expect(rebaseEdits(current, base, next)).toEqual({
      name: 'New',
      size: 1024,
      config: { lang: 'en', topics: ['a'] },
    })
  })

  it('follows fields that the newer version added or removed', () => {
    type Loose = Record<string, unknown>
    const before: Loose = { kept: 1, gone: 2, mine: 3 }
    const current: Loose = { kept: 1, gone: 2, mine: 4, typed: 'x' }
    const next: Loose = { kept: 1, mine: 3, added: true }
    expect(rebaseEdits(current, before, next)).toEqual({
      kept: 1,
      mine: 4,
      typed: 'x',
      added: true,
    })
  })

  it('keeps a value the user cleared', () => {
    type Loose = Record<string, unknown>
    const before: Loose = { limit: 5, name: 'a' }
    const next: Loose = { limit: 6, name: 'b' }
    expect(rebaseEdits({ name: 'a' } as Loose, before, next)).toEqual({
      name: 'b',
    })
    expect(rebaseEdits({ limit: 5, name: '' }, before, next)).toEqual({
      limit: 6,
      name: '',
    })
  })
})

it('compares content regardless of key order and undefined entries', () => {
  expect(
    sameContent({ a: 1, b: { c: 2, d: 3 } }, { b: { d: 3, c: 2 }, a: 1 }),
  ).toBe(true)
  expect(sameContent({ a: 1, b: undefined }, { a: 1 })).toBe(true)
  expect(sameContent({ a: 1 }, { a: '1' })).toBe(false)
})

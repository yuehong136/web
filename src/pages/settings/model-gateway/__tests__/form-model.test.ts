import { describe, expect, it } from 'vitest'
import {
  ALIAS_PATTERN,
  expiryDraftOf,
  hasLimits,
  limitDraftOf,
  parseExpiry,
  parseExpiryDraft,
  parseLimits,
  parsePositiveInteger,
  parseQuota,
  presetExpiry,
  quotaDraftOf,
  toLocalInputValue,
} from '../form-model'

describe('limit parsing', () => {
  it('reads an empty field as unlimited and a positive integer as itself', () => {
    expect(parsePositiveInteger('')).toBeNull()
    expect(parsePositiveInteger('   ')).toBeNull()
    expect(parsePositiveInteger(' 60 ')).toBe(60)
  })

  it.each(['0', '-1', '1.5', '1e3', 'abc', '007', '2000000001'])(
    'rejects %s',
    (value) => {
      expect(parsePositiveInteger(value)).toBeUndefined()
    },
  )

  it('builds the three limits, or nothing when any field is invalid', () => {
    expect(parseLimits({ rpm: '60', tpm: '', parallel: '4' })).toEqual({
      rpm_limit: 60,
      tpm_limit: null,
      max_parallel_requests: 4,
    })
    expect(parseLimits({ rpm: '60', tpm: 'many', parallel: '' })).toBeNull()
  })

  it('round-trips stored limits through the draft', () => {
    const limits = { rpm_limit: 60, tpm_limit: null, max_parallel_requests: 4 }
    expect(parseLimits(limitDraftOf(limits))).toEqual(limits)
  })
})

describe('quota parsing', () => {
  const empty = quotaDraftOf([])

  const none = { tokens: '', usd: '' }
  const tokens = (amount: string) => ({ ...none, tokens: amount })
  const usd = (amount: string) => ({ ...none, usd: amount })

  it('sends no quota for a window left empty', () => {
    expect(parseQuota(empty)).toEqual([])
    expect(parseQuota({ ...empty, day: { tokens: '  ', usd: ' ' } })).toEqual(
      [],
    )
  })

  it('sends one quota for every amount, shortest window first and tokens before dollars', () => {
    expect(
      parseQuota({
        ...empty,
        month: { tokens: '5000000', usd: '50' },
        '5h': tokens('200000'),
      }),
    ).toEqual([
      { window: '5h', unit: 'tokens', limit: 200_000 },
      { window: 'month', unit: 'tokens', limit: 5_000_000 },
      { window: 'month', unit: 'usd', limit: 50 },
    ])
  })

  it('rejects an amount of tokens that is not a positive integer', () => {
    expect(parseQuota({ ...empty, day: tokens('0') })).toBeNull()
    expect(parseQuota({ ...empty, week: tokens('1.5') })).toBeNull()
  })

  it('takes an amount of dollars with cents and smaller, and nothing else', () => {
    expect(parseQuota({ ...empty, day: usd('12.5') })).toEqual([
      { window: 'day', unit: 'usd', limit: 12.5 },
    ])
    expect(parseQuota({ ...empty, day: usd('.000001') })).toEqual([
      { window: 'day', unit: 'usd', limit: 0.000001 },
    ])
    for (const amount of ['0', '0.0000001', '-5', '$5', '1e3', '2000000'])
      expect(parseQuota({ ...empty, week: usd(amount) })).toBeNull()
  })

  it('accepts quotas above the rate-limit ceiling', () => {
    expect(parseQuota({ ...empty, month: tokens('50000000000') })).toEqual([
      { window: 'month', unit: 'tokens', limit: 50_000_000_000 },
    ])
  })

  it('opens the quotas of a key as an amount per window and unit', () => {
    expect(
      quotaDraftOf([
        { window: '5h', unit: 'tokens', limit: 50 },
        { window: 'day', unit: 'tokens', limit: 1000 },
        { window: 'day', unit: 'usd', limit: 2.5 },
      ]),
    ).toEqual({
      '5h': tokens('50'),
      day: { tokens: '1000', usd: '2.5' },
      week: none,
      month: none,
    })
    expect(empty).toEqual({ '5h': none, day: none, week: none, month: none })
  })

  it('knows whether any limit or quota is set', () => {
    const unlimited = { rpm: '', tpm: '', parallel: '' }
    expect(hasLimits(unlimited, empty)).toBe(false)
    expect(hasLimits({ ...unlimited, tpm: '10' }, empty)).toBe(true)
    expect(hasLimits(unlimited, { ...empty, week: tokens('100') })).toBe(true)
    expect(hasLimits(unlimited, { ...empty, month: usd('20') })).toBe(true)
  })
})

describe('aliases', () => {
  it.each(['chat-default', 'org/model:v1', 'a', 'gpt-6.1@prod'])(
    'accepts %s',
    (name) => expect(ALIAS_PATTERN.test(name)).toBe(true),
  )

  it.each(['', '-leading', 'has space', '中文', 'a'.repeat(129)])(
    'rejects %s',
    (name) => expect(ALIAS_PATTERN.test(name)).toBe(false),
  )
})

describe('expiry', () => {
  const now = Date.parse('2026-11-15T10:00:00Z')

  it('reads an empty value as "never expires"', () => {
    expect(parseExpiry('', now)).toBeNull()
  })

  it('accepts only instants in the future', () => {
    expect(parseExpiry('2026-11-14T10:00', now)).toBeUndefined()
    expect(parseExpiry('not a date', now)).toBeUndefined()
    const parsed = parseExpiry('2027-01-01T00:00', now)
    expect(parsed).toBe(new Date('2027-01-01T00:00').toISOString())
  })

  it('round-trips an instant through the local input value', () => {
    const iso = new Date('2027-03-04T05:06').toISOString()
    expect(toLocalInputValue(iso)).toBe('2027-03-04T05:06')
    expect(toLocalInputValue(null)).toBe('')
    expect(toLocalInputValue('garbage')).toBe('')
  })
})

describe('expiry presets', () => {
  const now = new Date(2026, 10, 17, 10, 30).getTime()

  it('ends a preset at the end of that local day', () => {
    const at = presetExpiry(30, now)
    expect([at.getFullYear(), at.getMonth(), at.getDate()]).toEqual([
      2026, 11, 17,
    ])
    expect([at.getHours(), at.getMinutes()]).toEqual([23, 59])
  })

  it('sends null for never, an instant for a preset, nothing for a bad custom value', () => {
    expect(parseExpiryDraft({ preset: 'never', custom: '' }, now)).toBeNull()
    expect(parseExpiryDraft({ preset: '90', custom: '' }, now)).toBe(
      presetExpiry(90, now).toISOString(),
    )
    expect(
      parseExpiryDraft({ preset: 'custom', custom: '' }, now),
    ).toBeUndefined()
    expect(
      parseExpiryDraft({ preset: 'custom', custom: '2026-11-01T00:00' }, now),
    ).toBeUndefined()
  })

  it('opens a stored expiry as a custom time and none as never', () => {
    const iso = new Date(2027, 1, 15, 23, 59).toISOString()
    expect(expiryDraftOf(iso)).toEqual({
      preset: 'custom',
      custom: '2027-02-15T23:59',
    })
    expect(expiryDraftOf(null)).toEqual({ preset: 'never', custom: '' })
  })
})

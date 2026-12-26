import { describe, expect, it } from 'vitest'
import {
  fillOutcome,
  mergeAIFields,
  undoAIFill,
  type FillFields,
} from '../merge-ai-fields'

const typed: FillFields = {
  party: { value: 'My own text' },
  amount: { value: '' },
  date: { value: '  ' },
  city: { value: 'Shanghai' },
}

describe('merging an AI answer into the form', () => {
  it('fills what is empty and only suggests where the user wrote something', () => {
    const merged = mergeAIFields(typed, {
      party: 'Acme Ltd',
      amount: '120000',
      date: '2026-12-24',
    })
    expect(merged).toEqual({
      party: { value: 'My own text', suggestion: 'Acme Ltd' },
      amount: { value: '120000', ai: true },
      date: { value: '2026-12-24', ai: true },
      // Not in the answer.
      city: { value: 'Shanghai' },
    })
    expect(fillOutcome(merged, typed)).toEqual({ filled: 2, differ: 1 })
  })

  it('ignores blank answers, equal answers and keys the document does not have', () => {
    const merged = mergeAIFields(typed, {
      party: ' My own text ',
      city: '',
      unknown: 'x',
    })
    expect(merged).toEqual(typed)
    expect(fillOutcome(merged, typed)).toEqual({ filled: 0, differ: 0 })
  })

  it('replaces its own earlier value on the next round', () => {
    const first = mergeAIFields(typed, { amount: '1' })
    expect(mergeAIFields(first, { amount: '2' }).amount).toEqual({
      value: '2',
      ai: true,
    })
  })
})

describe('undoing an AI fill', () => {
  const merged = mergeAIFields(typed, {
    party: 'Acme Ltd',
    amount: '120000',
    date: '2026-12-24',
  })

  it('brings back the form as it was', () => {
    expect(undoAIFill(merged, typed)).toEqual(typed)
  })

  it('also takes back a suggestion that was used, and leaves later typing alone', () => {
    const since: FillFields = {
      ...merged,
      party: { value: 'Acme Ltd', ai: true },
      amount: { value: '99' },
    }
    expect(undoAIFill(since, typed)).toEqual({
      ...typed,
      amount: { value: '99' },
    })
  })
})

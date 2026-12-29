import { describe, expect, it } from 'vitest'
import {
  readDocumentListParams,
  readMetadataFilter,
  writeDocumentListParams,
  writeMetadataFilter,
} from '../hooks/document-list-params'

const read = (search: string) =>
  readDocumentListParams(new URLSearchParams(search))
const DEFAULTS = {
  keywords: '',
  page: 1,
  pageSize: 20,
  sort: 'newest',
  type: [],
  run: [],
}

describe('documents list address', () => {
  it('leaves defaults out and keeps parameters that belong to others', () => {
    expect(read('')).toEqual(DEFAULTS)
    expect(
      writeDocumentListParams(
        new URLSearchParams('import=1&page=3&q=old'),
        read(''),
      ).toString(),
    ).toBe('import=1')
  })

  it('reads back what it writes', () => {
    const value = {
      keywords: '合同 A&B',
      page: 3,
      pageSize: 50,
      sort: 'name' as const,
      type: ['pdf', 'docx'],
      run: ['4', '1'],
    }
    const search = writeDocumentListParams(
      new URLSearchParams('import=1'),
      value,
    )
    expect(read(search.toString())).toEqual(value)
    expect(search.get('import')).toBe('1')
  })

  it.each([
    'page=0',
    'page=-2',
    'page=1.5',
    'page=1e3',
    'page=99999999',
    'size=7',
    'size=abc',
    'sort=toString',
    'sort=',
    'status=done',
    'q=%20%20',
    'type=',
  ])('falls back to the default for %s', (search) => {
    expect(read(search)).toEqual(DEFAULTS)
  })

  it('keeps metadata filters with the history entry, next to other state', () => {
    const state = writeMetadataFilter({ from: 'home' }, { author: ['Ada'] })
    expect(state).toEqual({
      from: 'home',
      documentMetadata: { author: ['Ada'] },
    })
    expect(readMetadataFilter(state)).toEqual({ author: ['Ada'] })
    expect(writeMetadataFilter(state, {})).toEqual({ from: 'home' })
    expect(writeMetadataFilter(null, { author: [] })).toBeNull()
    for (const damaged of [
      null,
      'text',
      { documentMetadata: 'text' },
      { documentMetadata: { author: 'Ada', year: [], page: [1] } },
    ])
      expect(readMetadataFilter(damaged)).toEqual({})
  })
})

it('keeps only complete metadata selections when a restored field is missing', () => {
  const stored = {
    documentMetadata: {
      author: ['Ada', 'Grace'],
      year: [],
      country: undefined,
      category: null,
      region: ['East', null],
      topic: ['Search'],
    },
    from: 'workspace',
  }
  const valid = { author: ['Ada', 'Grace'], topic: ['Search'] }
  expect(readMetadataFilter(stored)).toEqual(valid)
  expect(writeMetadataFilter(stored, valid)).toEqual({
    documentMetadata: valid,
    from: 'workspace',
  })
  expect(writeMetadataFilter(stored, {})).toEqual({ from: 'workspace' })
})

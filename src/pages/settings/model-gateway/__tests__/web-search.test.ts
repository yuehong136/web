import { describe, expect, it } from 'vitest'
import type { GatewayWebSearch } from '@/api/model-gateway'
import {
  SEARCH_PROVIDERS,
  hostOf,
  keyIsSaved,
  searchDraftOf,
  searchInput,
  type SearchDraft,
} from '../web-search'

const tavily: GatewayWebSearch = {
  provider: 'tavily',
  api_base: null,
  max_results: 4,
  has_api_key: true,
}
const draft = (values: Partial<SearchDraft>): SearchDraft => ({
  ...searchDraftOf(null),
  ...values,
})

describe('the search service form', () => {
  it('opens switched off, or on what is saved, never with the key', () => {
    expect(searchDraftOf(null)).toEqual({
      provider: '',
      apiKey: '',
      address: '',
      maxResults: '5',
    })
    expect(searchDraftOf(tavily)).toEqual({
      provider: 'tavily',
      apiKey: '',
      address: '',
      maxResults: '4',
    })
  })

  it('switches web search off when no service is chosen', () => {
    expect(searchInput(draft({}), tavily)).toEqual({ ok: true, input: null })
  })

  it('leaves a key the server already has out of the body', () => {
    expect(searchInput(searchDraftOf(tavily), tavily)).toEqual({
      ok: true,
      input: { provider: 'tavily', max_results: 4 },
    })
    expect(
      searchInput(draft({ provider: 'tavily', apiKey: ' tvly-new ' }), tavily),
    ).toEqual({
      ok: true,
      input: { provider: 'tavily', api_key: 'tvly-new', max_results: 5 },
    })
  })

  it('asks for a key when the saved one belongs to another service', () => {
    const brave = draft({ provider: 'brave' })
    expect(keyIsSaved(brave, tavily)).toBe(false)
    expect(searchInput(brave, tavily)).toEqual({
      ok: false,
      errorKey: 'settings.modelGateway.models.webSearch.errors.apiKey',
    })
    expect(searchInput(draft({ provider: 'tavily' }), null).ok).toBe(false)
  })

  it('takes a self-hosted service by its address and no key', () => {
    expect(
      searchInput(
        draft({ provider: 'searxng', address: ' http://searx.internal:8080 ' }),
        null,
      ),
    ).toEqual({
      ok: true,
      input: {
        provider: 'searxng',
        api_base: 'http://searx.internal:8080',
        max_results: 5,
      },
    })
    expect(
      searchInput(
        draft({ provider: 'searxng', address: 'searx.internal' }),
        null,
      ),
    ).toEqual({
      ok: false,
      errorKey: 'settings.modelGateway.models.webSearch.errors.address',
    })
  })

  it.each(['0', '21', '2.5', '', 'ten'])(
    'rejects %j results per search',
    (maxResults) =>
      expect(
        searchInput(
          draft({
            provider: 'searxng',
            address: 'http://searx.internal:8080',
            maxResults,
          }),
          null,
        ),
      ).toEqual({
        ok: false,
        errorKey: 'settings.modelGateway.models.webSearch.errors.maxResults',
      }),
  )

  it('offers each service once', () => {
    const ids = SEARCH_PROVIDERS.map((provider) => provider.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(
      SEARCH_PROVIDERS.filter((provider) => provider.needsAddress).map(
        (provider) => provider.id,
      ),
    ).toEqual(['searxng'])
  })

  it('names a result by its host', () => {
    expect(hostOf('https://www.example.org/suite?x=1')).toBe('example.org')
    expect(hostOf('not a url')).toBe('not a url')
  })
})

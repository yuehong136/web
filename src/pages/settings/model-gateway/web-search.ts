import type {
  GatewaySearchProvider,
  GatewayWebSearch,
  GatewayWebSearchInput,
} from '@/api/model-gateway'
import { PREFIX } from './utils'

/** What each search service needs to be reached, and where its keys are issued. */
export interface SearchProviderInfo {
  id: GatewaySearchProvider
  /** The service's own name; not translated. */
  label: string
  needsKey: boolean
  /** A service the owner runs: it is reached at the owner's address. */
  needsAddress: boolean
  site: string
}

export const SEARCH_PROVIDERS: readonly SearchProviderInfo[] = [
  {
    id: 'tavily',
    label: 'Tavily',
    needsKey: true,
    needsAddress: false,
    site: 'https://tavily.com',
  },
  {
    id: 'brave',
    label: 'Brave Search',
    needsKey: true,
    needsAddress: false,
    site: 'https://brave.com/search/api/',
  },
  {
    id: 'exa_ai',
    label: 'Exa',
    needsKey: true,
    needsAddress: false,
    site: 'https://exa.ai',
  },
  {
    id: 'serper',
    label: 'Serper',
    needsKey: true,
    needsAddress: false,
    site: 'https://serper.dev',
  },
  {
    id: 'perplexity',
    label: 'Perplexity',
    needsKey: true,
    needsAddress: false,
    site: 'https://docs.perplexity.ai',
  },
  {
    id: 'firecrawl',
    label: 'Firecrawl',
    needsKey: true,
    needsAddress: false,
    site: 'https://firecrawl.dev',
  },
  {
    id: 'linkup',
    label: 'Linkup',
    needsKey: true,
    needsAddress: false,
    site: 'https://linkup.so',
  },
  {
    id: 'searxng',
    label: 'SearXNG',
    needsKey: false,
    needsAddress: true,
    site: 'https://docs.searxng.org',
  },
]

export const searchProvider = (id: string): SearchProviderInfo | undefined =>
  SEARCH_PROVIDERS.find((provider) => provider.id === id)

/** The form's state; `provider` is empty while web search is switched off. */
export interface SearchDraft {
  provider: GatewaySearchProvider | ''
  /** Never filled from the server: a stored key is not sent back. */
  apiKey: string
  address: string
  maxResults: string
}

export const DEFAULT_MAX_RESULTS = 5
const MAX_RESULTS = 20

export const searchDraftOf = (
  saved: GatewayWebSearch | null | undefined,
): SearchDraft => ({
  provider: saved?.provider ?? '',
  apiKey: '',
  address: saved?.api_base ?? '',
  maxResults: String(saved?.max_results ?? DEFAULT_MAX_RESULTS),
})

/** Whether the server already holds a key for the service the draft names. */
export const keyIsSaved = (
  draft: SearchDraft,
  saved: GatewayWebSearch | null | undefined,
): boolean =>
  Boolean(saved && saved.has_api_key && saved.provider === draft.provider)

export type SearchInputResult =
  | { ok: true; input: GatewayWebSearchInput | null }
  | { ok: false; errorKey: string }

const ERRORS = `${PREFIX}.models.webSearch.errors`

/**
 * The settings body the draft stands for: `null` switches web search off.
 * A key the server already has is left out, so it stays as it is.
 */
export function searchInput(
  draft: SearchDraft,
  saved: GatewayWebSearch | null | undefined,
): SearchInputResult {
  if (draft.provider === '') return { ok: true, input: null }
  const provider = searchProvider(draft.provider)
  if (!provider) return { ok: false, errorKey: `${ERRORS}.provider` }
  const apiKey = draft.apiKey.trim()
  if (provider.needsKey && !apiKey && !keyIsSaved(draft, saved))
    return { ok: false, errorKey: `${ERRORS}.apiKey` }
  const address = draft.address.trim()
  if (provider.needsAddress && !/^https?:\/\/\S+$/.test(address))
    return { ok: false, errorKey: `${ERRORS}.address` }
  const maxResults = /^\d{1,2}$/.test(draft.maxResults.trim())
    ? Number(draft.maxResults.trim())
    : 0
  if (maxResults < 1 || maxResults > MAX_RESULTS)
    return { ok: false, errorKey: `${ERRORS}.maxResults` }
  return {
    ok: true,
    input: {
      provider: provider.id,
      ...(apiKey ? { api_key: apiKey } : {}),
      ...(provider.needsAddress ? { api_base: address } : {}),
      max_results: maxResults,
    },
  }
}

/** The host of a result's address, which is what tells sources apart at a glance. */
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

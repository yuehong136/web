/** Why a run failed, as far as its message tells. */
export type SyncErrorKind =
  | 'documents'
  | 'timeout'
  | 'rateLimit'
  | 'credentials'
  | 'permission'
  | 'notFound'
  | 'network'
  | 'deletion'
  | 'unknown'

/** The part of the configuration that can fix it. */
export type ConfigSection = 'connection' | 'scope' | 'schedule'

export interface SyncErrorReason {
  kind: SyncErrorKind
  /** Documents that failed, when the message counts them. */
  count?: number
  section?: ConfigSection
}

// The backend stores the connector's own words and no code. First match wins,
// so the messages it writes itself come before what a provider may have said.
const RULES: readonly [SyncErrorKind, RegExp, ConfigSection?][] = [
  ['documents', /(\d+) document\(s\) failed during synchronization/i],
  ['timeout', /task timeout after/i, 'schedule'],
  [
    'rateLimit',
    /\b429\b|rate.?limit|too many requests|throttl|quota exceeded|exceeded '\d+' retries/i,
    'schedule',
  ],
  [
    'credentials',
    /\b401\b|unauthori[sz]ed|unauthenticated|(missing|invalid|incorrect|expired|bad)\b.{0,40}\b(credentials?|tokens?|api.?key|access.?key|secret|password|signature|grant)|(credentials?|tokens?|key|password)\b.{0,40}\b(missing|invalid|incorrect|expired|revoked)|authentication failed|failed to authenticate|InvalidAccessKeyId|SignatureDoesNotMatch|access denied for user|invalid_(client|grant|auth)/i,
    'connection',
  ],
  [
    'permission',
    /\b403\b|forbidden|permission|access.?denied|not authorized|missing_scope/i,
    'connection',
  ],
  [
    'notFound',
    /\b404\b|not.?found|does not exist|doesn't exist|no.?such/i,
    'scope',
  ],
  [
    'network',
    /time(d |d-)?out|connection ?(error|refused|reset|aborted|closed|failed|lost)|(can't|cannot|could not|failed to|unable to) (connect|reach)|unreachable|max retries exceeded|getaddrinfo|name resolution|name or service|\bdns\b|\bssl\b|certificate|\b50[234]\b|ECONN|network error/i,
    'connection',
  ],
  ['deletion', /^deleted-file reconciliation failed/i, 'schedule'],
]

export function explainSyncError(message?: string | null): SyncErrorReason {
  for (const [kind, pattern, section] of RULES) {
    const match = message?.match(pattern)
    if (match)
      return {
        kind,
        section,
        ...(kind === 'documents' && { count: Number(match[1]) }),
      }
  }
  return { kind: 'unknown' }
}

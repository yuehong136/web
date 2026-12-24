import type { ReactNode } from 'react'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import type { GatewayLog } from '@/api/model-gateway'
import { Button } from '@/components/ui/button'
import {
  PREFIX,
  audioSeconds,
  clientLabel,
  endpointPath,
  errorCodeOf,
  errorExplanation,
  formatCount,
  formatDuration,
  formatInstant,
  logFailed,
  spokeOtherwise,
  textCharacters,
  webSearches,
  webSearchesBy,
} from '../../utils'
import { formatCost } from '../../pricing'
import { retriesOf } from '../../routing'
import { StatusCode } from '../status-code'

/** "support-bot · qwen-plus", the heading of the detail panel. */
export const logDetailTitle = (t: TFunction, log: GatewayLog): string =>
  [log.key_name, log.model].filter(Boolean).join(' · ') ||
  t(`${PREFIX}.tabs.logs`)

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-fg-subtle">{label}</dt>
      <dd className="min-w-0 break-words text-fg">{children}</dd>
    </>
  )
}

/** One call: outcome, timing and where it went. Bodies are never stored. */
export function LogDetail({
  log,
  onViewSession,
}: {
  log: GatewayLog
  /** Shows every call of a client session. */
  onViewSession?: (sessionId: string) => void
}) {
  const { t } = useTranslation()
  const failed = logFailed(log)
  const code = errorCodeOf(log)
  const explanation = errorExplanation(t, log)
  const firstShare =
    log.first_token_ms !== null && log.duration_ms > 0
      ? Math.min(100, (log.first_token_ms / log.duration_ms) * 100)
      : 0
  const empty = t(`${PREFIX}.common.empty`)
  const tokens =
    log.total_tokens === null
      ? t(`${PREFIX}.common.unknown`)
      : t(`${PREFIX}.logs.detail.tokensValue`, {
          prompt:
            log.prompt_tokens === null ? '-' : formatCount(log.prompt_tokens),
          completion:
            log.completion_tokens === null
              ? '-'
              : formatCount(log.completion_tokens),
          total: formatCount(log.total_tokens),
        })
  const source = ['reported', 'estimated', 'unavailable'].includes(
    log.usage_source,
  )
    ? t(`${PREFIX}.logs.detail.sources.${log.usage_source}`)
    : log.usage_source
  const searches = webSearches(log)
  const heard = audioSeconds(log)
  const characters = textCharacters(log)
  // A service that counts time or characters has no tokens to report: nothing is unknown.
  const countsNoTokens =
    log.total_tokens === null &&
    (heard !== null || (characters !== null && typeof log.cost === 'number'))
  const generated = log.usage_details?.generated_images
  const tool = log.usage_details?.image_generation
  const image =
    tool && typeof tool === 'object' ? (tool as Record<string, unknown>) : null
  const imageCost =
    typeof image?.cost_usd === 'string' && image.cost_usd.trim() !== ''
      ? Number(image.cost_usd)
      : Number.NaN

  return (
    <div className="flex flex-col gap-space-lg">
      <div className="flex flex-wrap items-center gap-space-sm">
        <StatusCode code={log.status_code} />
        {log.started_at ? (
          <time dateTime={log.started_at} className="text-sm text-fg-muted">
            {t(`${PREFIX}.logs.detail.time`, {
              value: formatInstant(log.started_at),
            })}
          </time>
        ) : null}
      </div>

      {failed && (code || explanation) ? (
        <div
          role="note"
          className="rounded-radius-md border border-danger-line bg-danger-soft p-space-md text-sm"
        >
          {code ? <div className="font-mono text-danger-fg">{code}</div> : null}
          {explanation ? (
            <p className="mt-space-2xs text-fg">{explanation}</p>
          ) : null}
        </div>
      ) : null}

      <section aria-label={t(`${PREFIX}.logs.detail.durationLabel`)}>
        <h3 className="mb-space-sm text-sm font-semibold text-fg">
          {t(`${PREFIX}.logs.detail.duration`)}
        </h3>
        <div className="flex h-2.5 overflow-hidden rounded-radius-full bg-fill-pressed">
          {firstShare > 0 ? (
            <div
              className="h-full bg-info-fg"
              style={{ width: `${firstShare}%` }}
            />
          ) : null}
          <div className="h-full flex-1 bg-accent-solid" />
        </div>
        <div className="mt-space-xs flex justify-between text-xs text-fg-muted">
          <span>
            {log.first_token_ms !== null
              ? t(
                  characters === null
                    ? `${PREFIX}.logs.detail.firstToken`
                    : `${PREFIX}.logs.detail.firstSound`,
                  { value: formatDuration(log.first_token_ms) },
                )
              : t(
                  characters === null
                    ? `${PREFIX}.logs.detail.noFirstToken`
                    : `${PREFIX}.logs.detail.noFirstSound`,
                )}
          </span>
          <span>
            {t(`${PREFIX}.logs.detail.total`, {
              value: formatDuration(log.duration_ms),
            })}
          </span>
        </div>
      </section>

      {retriesOf(log) > 0 ? (
        <section>
          <h3 className="mb-space-2xs text-sm font-semibold text-fg">
            {t(`${PREFIX}.logs.detail.attempts`)}
          </h3>
          <p className="mb-space-sm text-xs text-fg-subtle">
            {t(`${PREFIX}.logs.detail.attemptsHint`)}
          </p>
          <ol className="flex flex-col gap-space-xs">
            {(log.attempts ?? []).map((attempt, index) => (
              <li
                key={index}
                className="flex items-center gap-space-sm rounded-radius-md border border-line-subtle px-space-sm py-space-xs text-sm"
              >
                <span className="w-4 text-xs text-fg-subtle tabular-nums">
                  {index + 1}
                </span>
                <StatusCode code={attempt.status_code} />
                <span className="min-w-0 flex-1 truncate">
                  <span className="font-mono text-fg">
                    {attempt.model_name}
                  </span>
                  <span className="text-xs text-fg-subtle">
                    {' · '}
                    {attempt.provider}
                    {attempt.instance_name ? ` / ${attempt.instance_name}` : ''}
                    {attempt.error_code ? ` · ${attempt.error_code}` : ''}
                  </span>
                </span>
                <span className="text-xs whitespace-nowrap text-fg-muted tabular-nums">
                  {formatDuration(attempt.duration_ms)}
                </span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <dl className="grid grid-cols-[auto_1fr] gap-x-space-lg gap-y-space-xs text-sm">
        <Field label={t(`${PREFIX}.logs.detail.requestId`)}>
          <span className="font-mono text-xs">{log.id}</span>
        </Field>
        <Field label={t(`${PREFIX}.logs.detail.calledName`)}>
          <span className="font-mono">{log.model ?? empty}</span>
        </Field>
        <Field label={t(`${PREFIX}.logs.detail.upstream`)}>
          <span className="font-mono">
            {log.upstream_model_name ?? t(`${PREFIX}.logs.detail.notForwarded`)}
          </span>
        </Field>
        <Field label={t(`${PREFIX}.logs.detail.endpoint`)}>
          <span className="font-mono">
            {endpointPath(log.endpoint)}
            {log.stream ? ` · ${t(`${PREFIX}.endpoints.stream`)}` : ''}
          </span>
        </Field>
        {characters === null ? null : (
          <Field label={t(`${PREFIX}.logs.detail.characters`)}>
            {formatCount(characters)}
          </Field>
        )}
        {spokeOtherwise(log) ? (
          <Field label={t(`${PREFIX}.logs.detail.wording`)}>
            {t(`${PREFIX}.logs.detail.wordingDiffers`)}
          </Field>
        ) : null}
        {heard === null ? null : (
          <Field label={t(`${PREFIX}.logs.detail.audio`)}>
            {formatDuration(heard * 1000)}
          </Field>
        )}
        {countsNoTokens ? null : (
          <Field label={t(`${PREFIX}.logs.detail.tokens`)}>{tokens}</Field>
        )}
        {log.cache_read_input_tokens ? (
          <Field label={t(`${PREFIX}.logs.detail.cachedTokens`)}>
            {formatCount(log.cache_read_input_tokens)}
          </Field>
        ) : null}
        {searches > 0 ? (
          <Field label={t(`${PREFIX}.logs.detail.webSearches`)}>
            {t(
              webSearchesBy(log) === 'service'
                ? `${PREFIX}.logs.detail.webSearchCountService`
                : `${PREFIX}.logs.detail.webSearchCount`,
              { count: searches },
            )}
          </Field>
        ) : null}
        {typeof generated === 'number' && Number.isSafeInteger(generated) && (
          <Field label={t(`${PREFIX}.logs.detail.images`)}>
            {formatCount(generated)}
            {typeof image?.model === 'string' && (
              <span className="font-mono text-fg-muted"> · {image.model}</span>
            )}
          </Field>
        )}
        {image && (
          <>
            <Field label={t(`${PREFIX}.logs.detail.imageTokens`)}>
              {typeof image.total_tokens === 'number'
                ? formatCount(image.total_tokens)
                : t(`${PREFIX}.common.unknown`)}
            </Field>
            <Field label={t(`${PREFIX}.logs.detail.imageCost`)}>
              {Number.isFinite(imageCost)
                ? formatCost(imageCost)
                : t(`${PREFIX}.common.unknown`)}
            </Field>
          </>
        )}
        {log.cost === undefined ? null : (
          <Field
            label={t(
              image
                ? `${PREFIX}.logs.detail.knownCost`
                : `${PREFIX}.logs.detail.cost`,
            )}
          >
            {log.cost === null
              ? t(`${PREFIX}.logs.detail.noCost`)
              : formatCost(log.cost)}
          </Field>
        )}
        <Field label={t(`${PREFIX}.logs.detail.usageSource`)}>{source}</Field>
        <Field label={t(`${PREFIX}.logs.detail.endUser`)}>
          <span className="font-mono">{log.end_user ?? empty}</span>
        </Field>
        <Field label={t(`${PREFIX}.logs.detail.clientIp`)}>
          <span className="font-mono">{log.client_ip ?? empty}</span>
        </Field>
        {/* Absent on servers that do not log the client. */}
        {log.client === undefined ? null : (
          <Field label={t(`${PREFIX}.logs.detail.client`)}>
            {clientLabel(log) ?? empty}
          </Field>
        )}
        {log.session_id ? (
          <Field label={t(`${PREFIX}.logs.detail.session`)}>
            <span className="font-mono text-xs">{log.session_id}</span>
            {onViewSession ? (
              <Button
                variant="link"
                size="sm"
                className="ml-space-sm h-auto min-h-0 px-0 py-0"
                onClick={() => onViewSession(log.session_id ?? '')}
              >
                {t(`${PREFIX}.logs.detail.viewSession`)}
              </Button>
            ) : null}
          </Field>
        ) : null}
      </dl>
      <p className="text-xs text-fg-subtle">
        {t(`${PREFIX}.logs.detail.noBody`)}
      </p>
    </div>
  )
}

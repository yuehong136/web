import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, ChevronDown, RefreshCw, Sparkles } from 'lucide-react'
import type {
  BackgroundInput,
  BackgroundQuote,
  LayoutDraft,
} from '@/api/image-layouts'
import { ProviderLogo } from '@/components/patterns/provider-logo'
import { Button } from '@/components/ui/button'
import { SelectWithSearch } from '@/components/ui/select-with-search'
import { Textarea } from '@/components/ui/textarea'
import { useImageBatch } from '@/hooks/use-image-generation-request'
import { useBackgroundRequests } from '@/hooks/use-layout-request'
import { formatImageCost } from '@/lib/image-cost'
import { createSubmissionIds } from '@/lib/submission-ids'
import { BatchUsage } from '@/pages/images/batch-usage'
import type { ImageModel } from '@/pages/images/draft'
import { layoutNs } from '@/pages/images/draft-bar'
import { WorkError } from '@/pages/images/work-feedback'
import type { StudioDraft } from '@/pages/images/use-studio-draft'

const key = layoutNs + 'background.'
type Props = {
  work: string
  models: ImageModel[]
  draft: StudioDraft
  row?: LayoutDraft
  disabled: boolean
  preview: boolean
  canAccept: boolean
  refresh: () => void
  submitting: (busy: boolean) => void
}

function Cost({ offer }: { offer: BackgroundQuote }) {
  const { t, i18n } = useTranslation()
  const usd = offer.estimated_cost_usd
  const cny = offer.estimated_cost_cny
  const value =
    cny !== null
      ? formatImageCost(i18n.language, cny, 'CNY')
      : usd !== null
        ? formatImageCost(i18n.language, usd, 'USD')
        : null
  return (
    <strong>
      {value !== null
        ? t(key + 'estimate', { value })
        : t(key + (offer.quote_kind === 'metered' ? 'metered' : 'unknownCost'))}
    </strong>
  )
}

function Approval({
  models,
  work,
  draft,
  disabled,
  preview,
  submitting,
  refresh,
}: Props) {
  const { t, i18n } = useTranslation()
  const [expanded, expand] = useState(false)
  const [prompt, type] = useState('')
  const [modelId, select] = useState<string>()
  const [ids] = useState(() => createSubmissionIds<unknown>())
  const [expired, setExpired] = useState(false)
  const lock = useRef(false)
  const { quote, approve } = useBackgroundRequests(work)
  const row = draft.confirmed
  const model = models.find((item) => item.id === modelId) ?? models[0]
  const proposal = quote.data
  const input: BackgroundInput = {
    model_id: model?.id ?? '',
    prompt: prompt.trim(),
  }
  const offer =
    proposal &&
    proposal.revision === row?.revision &&
    quote.variables?.draft.id === row?.id &&
    proposal.model_id === input.model_id &&
    quote.variables?.input.prompt === input.prompt
      ? proposal
      : undefined
  useEffect(() => {
    if (!offer) return
    const timeout = window.setTimeout(
      () => setExpired(true),
      Math.max(0, Date.parse(offer.expires_at) - Date.now()),
    )
    return () => window.clearTimeout(timeout)
  }, [offer])
  const blocked =
    disabled ||
    !preview ||
    !row ||
    !draft.synced ||
    !input.model_id ||
    !input.prompt ||
    quote.isPending ||
    approve.isPending
  const plan = () => {
    if (blocked || !row) return
    setExpired(false)
    approve.reset()
    quote.mutate({ draft: row, input })
  }
  const run = async () => {
    if (!row || blocked || !offer || lock.current || expired) return
    if (Date.now() >= Date.parse(offer.expires_at)) {
      setExpired(true)
      return
    }
    lock.current = true
    submitting(true)
    const identity = [work, row.id, offer.plan_id, offer.plan_digest]
    try {
      await approve.mutateAsync({
        draft: row,
        input,
        offer,
        request_id: ids.request(identity),
      })
      ids.confirm(identity)
      quote.reset()
    } catch {
      // A lost response can still represent an active paid batch. Re-read
      // the draft, keeping this approval's idempotency key for recovery.
    } finally {
      refresh()
      submitting(false)
      lock.current = false
    }
  }
  return (
    <section className="layout-fields layout-ai">
      <Button
        type="button"
        size="sm"
        variant="secondary"
        aria-expanded={expanded}
        onClick={() => expand(!expanded)}
      >
        <Sparkles />
        {t(key + 'open')}
        <ChevronDown className={expanded ? 'rotate-180' : ''} />
      </Button>
      {expanded &&
        (model ? (
          <>
            <p>{t(key + 'scope')}</p>
            <SelectWithSearch
              ariaLabel={t('flow.imageGenerationModel')}
              value={model.id}
              disabled={approve.isPending || quote.isPending}
              options={models.map((item) => ({
                value: item.id,
                label: item.name,
                description: item.provider_name + ' · ' + item.instance_name,
                icon: (
                  <ProviderLogo
                    provider={item.provider_name}
                    size="xs"
                    tile={false}
                  />
                ),
              }))}
              placeholder={t('flow.selectModel')}
              onChange={(id) => {
                select(id)
                quote.reset()
              }}
            />
            <Textarea
              aria-label={t(key + 'prompt')}
              rows={3}
              maxLength={4000}
              value={prompt}
              placeholder={t(key + 'placeholder')}
              disabled={approve.isPending || quote.isPending}
              onChange={(event) => {
                type(event.target.value)
                quote.reset()
              }}
            />
            {offer && (
              <div className="layout-summary">
                <strong>{offer.provider + ' · ' + offer.model_name}</strong>
                <p>{t(key + 'sends', { count: offer.board_ids.length })}</p>
                <p>
                  {t(key + 'size')}
                  {offer.params.quality === 'low' ? ' · ' + t(key + 'low') : ''}
                </p>
                <blockquote className="max-h-24 overflow-auto wrap-anywhere whitespace-pre-wrap">
                  {input.prompt}
                </blockquote>
                <Cost offer={offer} />
                <p>
                  {expired
                    ? t(key + 'expired')
                    : t(key + 'until', {
                        time: new Date(offer.expires_at).toLocaleTimeString(
                          i18n.language,
                        ),
                      })}
                </p>
              </div>
            )}
            {quote.isError && <WorkError error={quote.error} />}
            {approve.isError && (
              <p role="alert" className="text-warning-fg">
                {t(key + 'uncertain')}
              </p>
            )}
            {offer && !expired ? (
              <Button
                type="button"
                size="sm"
                disabled={blocked}
                loading={approve.isPending}
                onClick={() => void run()}
              >
                {t(
                  key +
                    (approve.isError
                      ? 'recover'
                      : offer.quote_kind === 'per_image'
                        ? 'approve'
                        : 'approveMetered'),
                )}
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={blocked}
                loading={quote.isPending}
                onClick={plan}
              >
                {t(key + 'plan')}
              </Button>
            )}
          </>
        ) : (
          <p>{t(key + 'unavailable')}</p>
        ))}
    </section>
  )
}

function Review({
  row,
  draft,
  disabled,
  refresh,
  canAccept,
}: Props & { row: LayoutDraft }) {
  const { t } = useTranslation()
  const candidate = row.candidate!
  const pending = ['queued', 'running'].includes(candidate.state)
  const batch = useImageBatch(
    !pending && candidate.batch_id ? candidate.batch_id : undefined,
  )
  const ok = candidate.state === 'succeeded'
  const status = ok
    ? candidate.accepted
      ? 'accepted'
      : candidate.stale
        ? 'stale'
        : 'ready'
    : candidate.state
  return (
    <section className="layout-fields layout-ai">
      <div className="layout-row">
        <strong>
          <Sparkles className="size-icon-sm" />
          {t(key + 'candidate')}
        </strong>
        {batch.data && <BatchUsage batch={batch.data} />}
      </div>
      <p>{candidate.model_name}</p>
      <output>{t(key + 'status.' + status)}</output>
      <div className="layout-row">
        {(pending || status === 'unknown') && (
          <Button type="button" size="sm" variant="outline" onClick={refresh}>
            <RefreshCw />
            {t('common.refresh')}
          </Button>
        )}
        {!pending && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled}
            onClick={() => draft.decide('discard', row)}
          >
            {t(key + (candidate.accepted ? 'undo' : 'discard'))}
          </Button>
        )}
        {ok && !candidate.accepted && (
          <Button
            type="button"
            size="sm"
            disabled={disabled || (!candidate.stale && !canAccept)}
            onClick={() =>
              draft.decide(candidate.stale ? 'review' : 'accept', row)
            }
          >
            <Check />
            {t(key + (candidate.stale ? 'review' : 'accept'))}
          </Button>
        )}
      </div>
    </section>
  )
}
export function CandidateReview(props: Props) {
  return props.row?.candidate ? (
    <Review {...props} row={props.row} />
  ) : (
    <Approval {...props} />
  )
}

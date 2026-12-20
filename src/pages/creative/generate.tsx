import { useId, useRef, useState } from 'react'
import { ArrowDownToLine, ImagePlus, Images, Sparkles } from 'lucide-react'
import { type ImageBatch, isImagePending } from '@/api/image-generations'
import { formatImageCost, unpricedRequests } from '@/lib/image-cost'
import { getCurrentLanguage } from '@/locales/i18n'
import {
  useImageBatch,
  useImageBatchUsage,
  useImageGallery,
  useSubmitImage,
} from '@/hooks/use-image-generation-request'
import { useArtworkSupport } from '@/hooks/use-artwork-request'
import { useTenantModels } from '@/hooks/use-model-provider-request'
import {
  canGenerate,
  initialDraft,
  modelSizeIssue,
  sizeIssue,
  invalidParameter,
  createSubmissionKeys,
  repeatWarning,
  type Draft,
  type ImageModel,
} from '@/pages/images/draft'
import { versionContext } from '@/pages/images/version-binding'
import {
  billingWarning,
  exceedsWanPrompt,
} from '@/components/image-editor/image-limits'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select'
import { Problem, type Label as Caption, useText } from './common'
import { useDesk, useSession, useTimeline } from './session'
import { BatchPictures } from './take-media'

const grades: Record<string, Caption> = {
  low: 'lowQuality',
  medium: 'mediumQuality',
  high: 'highQuality',
  xhigh: 'xhighQuality',
  max: 'maxQuality',
  auto: 'autoQuality',
}
export function imagePresets(model: ImageModel, screen: string) {
  const spec = model.image_generation
  const { size, quality } = spec.parameters
  const sizes = size
    ? [
        ...new Set([
          ...(spec.size_limits && !size.enum ? [screen] : []),
          ...(size.enum ?? size.examples ?? []),
          ...(!size.enum ? (spec.size_limits?.presets ?? []) : []),
        ]),
      ].filter((value) => {
        const params = { size: value }
        return (
          !invalidParameter(params, spec.parameters) &&
          !modelSizeIssue(spec, params) &&
          !sizeIssue(model.provider_name, params, false, false)
        )
      })
    : []
  return { sizes, qualities: quality?.enum ?? quality?.examples ?? [] }
}
function Setting({
  name,
  values,
  value,
  select,
  match,
}: {
  name: 'quality' | 'size'
  values: string[]
  value: string
  select: (v: string) => void
  match?: string
}) {
  const tx = useText()
  return !values.length ? null : (
    <div>
      <div className="cs-line">
        <span className="cs-muted">{tx(name)}</span>
        {match && values.includes(match) && value !== match && (
          <button
            type="button"
            className="rounded-radius-sm text-xs text-accent-fg focus-ring hover:underline"
            onClick={() => select(match)}
          >
            {tx('matchFormat', { size: match.replace('x', ' × ') })}
          </button>
        )}
      </div>
      <Select
        value={value || 'default'}
        onValueChange={(v) => select(v === 'default' ? '' : v)}
      >
        <SelectTrigger aria-label={tx(name)}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="default">{tx('serviceDefault')}</SelectItem>
          {values.map((v) => (
            <SelectItem key={v} value={v}>
              {name === 'quality' && Object.hasOwn(grades, v)
                ? tx(grades[v])
                : v}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
function Charge({ batch }: { batch: ImageBatch }) {
  const tx = useText()
  const { data } = useImageBatchUsage(batch.id)
  const locale = getCurrentLanguage()
  if (!data || !data.requests)
    return <span className="cs-muted">{tx('costNotSet')}</span>
  const values = [
    data.cost_usd === null
      ? ''
      : tx('recordedPrice', {
          value: formatImageCost(locale, data.cost_usd, 'USD'),
        }),
    data.estimate
      ? tx('priceReference', {
          value: formatImageCost(locale, data.estimate.cost_cny, 'CNY'),
        })
      : '',
    unpricedRequests(data) ? tx('costNotSet') : '',
  ]
  return <div className="cs-muted">{values.filter(Boolean).join(' · ')}</div>
}
function Generated({ batch }: { batch: ImageBatch }) {
  const tx = useText()
  return (
    <section className="cs-receipt">
      <strong>
        {tx('latestOutput')} · {batch.model_name}
      </strong>
      {isImagePending(batch) ? (
        <output aria-live="polite">{tx('waitingImage')}</output>
      ) : (
        <>
          <Charge batch={batch} />
          {batch.state === 'succeeded' ? (
            <BatchPictures batch={batch} />
          ) : (
            <p role="alert">
              {tx(billingWarning(batch) ? 'dispatch_unknown' : 'imageFailed')}
            </p>
          )}
        </>
      )}
    </section>
  )
}
type Confirmation = { draft: Draft; model: string; summary: string }
function StudioImage({ models }: { models: ImageModel[] }) {
  const tx = useText()
  const { store, caps } = useSession()
  const support = useArtworkSupport()
  const gallery = useImageGallery()
  const formId = useId()
  const shot = useTimeline().positions.get(useDesk((s) => s.focus))?.shot
  const board = useDesk((s) => s.view === 'board')
  const screen = useDesk((s) =>
    caps.formats[s.view === 'board' ? s.doc.board.format : s.doc.format].join(
      'x',
    ),
  )
  const [choice, choose] = useState(models[0].id)
  const model = models.find((m) => m.id === choice) ?? models[0]
  const [text, describe] = useState('')
  const [size, resize] = useState('')
  const [quality, grade] = useState('')
  const [approve, confirm] = useState<Confirmation>()
  const [last, remember] = useState<string>()
  const [keys] = useState(createSubmissionKeys)
  const sending = useRef(false)
  const submission = useSubmitImage()
  const latest = useImageBatch(last)
  const current =
    latest.data ?? (last === submission.data?.id ? submission.data : undefined)
  const { sizes, qualities } = imagePresets(model, screen)
  const draft = initialDraft(null, [model])
  draft.prompt = text.trim()
  if (quality && qualities.includes(quality)) draft.params.quality = quality
  if (size && sizes.includes(size)) draft.params.size = size
  if (support.data?.write) draft.artwork_context = versionContext({}, draft)
  const bad =
    invalidParameter(draft.params, model.image_generation.parameters) ||
    exceedsWanPrompt(model.provider_name, draft.prompt)
  const repeated = repeatWarning(
    draft,
    gallery.data?.pages.flatMap((p) => p.items) ?? [],
  )
  const busy = submission.isPending || !!(current && isImagePending(current))
  const disabled =
    busy ||
    !draft.prompt ||
    !!bad ||
    !!repeated ||
    !gallery.isSuccess ||
    support.isLoading
  async function send() {
    if (!approve || sending.current || disabled) return
    const payload = approve.draft
    sending.current = true
    confirm(undefined)
    try {
      const result = await submission.mutateAsync(keys.request(payload))
      keys.confirm(payload)
      remember(result.id)
    } catch {
      // Keep the original request ID when the response is unconfirmed.
    } finally {
      sending.current = false
    }
  }
  return (
    <div className="cs-form">
      <div className="cs-line">
        <Label htmlFor={formId}>{tx('prompt')}</Label>
        {shot && !board && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              describe(
                [shot.title, shot.scene, shot.note].filter(Boolean).join('\n'),
              )
            }
          >
            <ArrowDownToLine />
            {tx('loadShot')}
          </Button>
        )}
      </div>
      <Textarea
        id={formId}
        aria-label={tx('prompt')}
        value={text}
        onChange={(e) => describe(e.target.value)}
        maxLength={32000}
        rows={5}
        placeholder={tx('typeImage')}
      />
      <p className="cs-muted">{tx('generateHelp')}</p>
      <Select
        value={model.id}
        onValueChange={(id) => {
          choose(id)
          resize('')
          grade('')
        }}
      >
        <SelectTrigger aria-label={tx('modelChoice')}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {models.map((m) => (
            <SelectItem key={m.id} value={m.id}>
              {m.name} · {m.instance_name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <div className="cs-fields">
        <Setting
          name="size"
          values={sizes}
          match={screen}
          value={sizes.includes(size) ? size : ''}
          select={resize}
        />
        <Setting
          name="quality"
          values={qualities}
          value={qualities.includes(quality) ? quality : ''}
          select={grade}
        />
      </div>
      {bad && <p role="alert">{tx('invalidSettings')}</p>}
      {repeated && !busy && (
        <p role="alert">
          {tx(
            repeated === 'alreadyPending' ? 'waitingImage' : 'dispatch_unknown',
          )}
        </p>
      )}
      <Problem reason={gallery.error ?? latest.error} />
      {submission.isError && <p role="alert">{tx('unknownRequest')}</p>}
      <Button
        disabled={disabled}
        loading={submission.isPending}
        onClick={() =>
          confirm({
            draft,
            model:
              model.name +
              ' · ' +
              model.provider_name +
              ' · ' +
              model.instance_name,
            summary:
              [draft.params.size, draft.params.quality]
                .filter(Boolean)
                .join(' · ') || tx('serviceDefault'),
          })
        }
      >
        <Sparkles />
        {tx('drawOne')}
      </Button>
      {current && <Generated batch={current} />}
      <Button
        size="sm"
        variant="outline"
        onClick={() => store.getState().inspect('gallery', true)}
      >
        <Images />
        {tx('historyPick')}
      </Button>
      {approve && (
        <ConfirmDialog
          open
          onOpenChange={(v) => {
            if (!v) confirm(undefined)
          }}
          title={tx('requestImage')}
          description={tx('oneImageCost', { model: approve.model })}
          onConfirm={() => void send()}
          confirmLabel={tx('drawOne')}
          icon={<ImagePlus />}
        >
          <p className="text-xs text-fg-muted">{approve.summary}</p>
          <p className="max-h-32 overflow-auto text-sm whitespace-pre-wrap">
            {approve.draft.prompt}
          </p>
        </ConfirmDialog>
      )}
    </div>
  )
}
export function Generate() {
  const tx = useText()
  const inventory = useTenantModels()
  const models = inventory.data?.filter(canGenerate) ?? []
  if (inventory.isLoading) return <output>{tx('loading')}</output>
  if (inventory.isError) return <Problem reason={inventory.error} />
  return models.length ? (
    <StudioImage models={models} />
  ) : (
    <p>{tx('cannotImage')}</p>
  )
}

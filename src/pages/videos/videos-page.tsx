import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowUpRight, Clapperboard } from 'lucide-react'
import { APIError } from '@/api/client'
import {
  awaitingVideo,
  supportsVideo,
  videoSizes,
  videoResolution,
  type VideoJob,
  type VideoRequest,
} from '@/api/videos'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { SelectWithSearch } from '@/components/ui/select-with-search'
import { MediaWorkspace } from '@/components/page-templates/media-workspace'
import { useTenantModels } from '@/hooks/use-model-provider-request'
import { useDocumentImage } from '@/hooks/use-document-image'
import { useCreateVideo, useVideoHistory } from '@/hooks/use-video-request'
import { createSubmissionIds } from '@/lib/submission-ids'
import { ROUTES } from '@/constants'
import { FrameField } from './frame-field'
import { VideoHistory } from './video-history'

type Draft = Omit<VideoRequest, 'request_id'>

function isPortrait(size: Draft['size']) {
  const [width, height] = size.split('x').map(Number)
  return height > width
}

function feedback(error: unknown) {
  if (error instanceof APIError) {
    switch (error.status) {
      case 409:
        return 'studio.videos.conflict'
      case 413:
        return 'studio.videos.invalid'
      case 422:
        return 'studio.videos.check'
      case 404:
        return 'studio.videos.changed'
      case 429:
        return 'studio.videos.queueFull'
    }
  }
  return 'studio.videos.unconfirmed'
}

function VideoForm({
  frame,
  inFlight,
  checking,
}: {
  frame: string | null
  inFlight: VideoJob[]
  checking: boolean
}) {
  const { t } = useTranslation()
  const inventory = useTenantModels()
  const models = inventory.data?.filter(supportsVideo) ?? []
  const [draft, setDraft] = useState<Draft>({
    model_id: '',
    prompt: '',
    size: '1280x720',
    seconds: 5,
    frame_id: frame && /^[a-f0-9]{32}$/.test(frame) ? frame : null,
  })
  const [note, setNote] = useState(
    frame && !draft.frame_id ? 'studio.videos.invalid' : '',
  )
  const [keys] = useState(() => createSubmissionIds<Draft>())
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const create = useCreateVideo()
  const picture = useDocumentImage(
    draft.frame_id ? { kind: 'runtime', fileId: draft.frame_id } : null,
  )
  if (!draft.model_id && models[0])
    setDraft({
      ...draft,
      model_id: models[0].id,
      size: videoSizes(models[0])[0],
    })
  const model = models.find((item) => item.id === draft.model_id)
  const kling = model?.provider_name === 'Kling'
  const frameRatio = kling && !!draft.frame_id
  const sizes = videoSizes(model)
  const disabled = busy || create.isPending
  // A reload must not turn an active render or copy retry into a second purchase.
  const duplicate = inFlight.find(
    (job) =>
      job.model_id === draft.model_id &&
      job.frame_id === draft.frame_id &&
      job.prompt === draft.prompt.trim() &&
      job.seconds === draft.seconds &&
      job.size === draft.size,
  )
  const canSubmit =
    !checking &&
    !duplicate &&
    !!model &&
    sizes.includes(draft.size) &&
    !inventory.isError &&
    !disabled &&
    !!draft.prompt.trim() &&
    (!draft.frame_id || !!picture.objectUrl)
  const change = (patch: Partial<Draft>) => {
    setDraft((old) => ({ ...old, ...patch }))
    setNote('')
  }
  const send = async () => {
    if (lock.current || !canSubmit) return
    lock.current = true
    const input = { ...draft, prompt: draft.prompt.trim() }
    setNote('')
    try {
      await create.mutateAsync({ ...input, request_id: keys.request(input) })
      keys.confirm(input)
      setNote('studio.videos.received')
    } catch (error) {
      setNote(feedback(error))
    } finally {
      lock.current = false
    }
  }
  return (
    <form
      className="space-y-space-base p-space-lg"
      onSubmit={(event) => {
        event.preventDefault()
        void send()
      }}
    >
      <fieldset disabled={disabled} className="min-w-0 space-y-space-base">
        <div className="space-y-space-xs">
          <Label htmlFor="video-model">{t('studio.videos.model')}</Label>
          {inventory.isPending ? (
            <output className="block text-sm text-fg-muted">
              {t('common.loading')}
            </output>
          ) : inventory.isError ? (
            <div role="alert" className="text-sm text-danger-fg">
              {t('studio.videos.modelsError')}{' '}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void inventory.refetch()}
              >
                {t('common.retry')}
              </Button>
            </div>
          ) : models.length ? (
            <>
              <SelectWithSearch
                id="video-model"
                ariaLabel={t('studio.videos.model')}
                value={draft.model_id}
                onChange={(model_id) => {
                  const next = models.find((item) => item.id === model_id)
                  const sizes = videoSizes(next)
                  change({
                    model_id,
                    size: sizes.includes(draft.size)
                      ? draft.size
                      : (sizes.find(
                          (size) => isPortrait(size) === isPortrait(draft.size),
                        ) ?? sizes[0]),
                  })
                }}
                placeholder={t('studio.videos.choose')}
                options={models.map((item) => ({
                  value: item.id,
                  label: item.name,
                  description: item.provider_name + ' · ' + item.instance_name,
                }))}
              />
              {!model && (
                <p role="alert" className="text-sm text-warning-fg">
                  {t('studio.videos.changed')}
                </p>
              )}
            </>
          ) : (
            <div className="rounded-radius-md bg-fill-muted p-space-sm text-sm text-fg-muted">
              <p>{t('studio.videos.missing')}</p>
              <Button asChild type="button" variant="link" size="sm">
                <Link to={ROUTES.SETTINGS_MODEL_PROVIDERS}>
                  {t('studio.videos.setup')}
                  <ArrowUpRight />
                </Link>
              </Button>
            </div>
          )}
          {kling && (
            <p className="text-xs leading-relaxed text-fg-muted">
              {model.name === 'kling-4.5-preview' && (
                <>{t('studio.videos.klingPreview')} </>
              )}
              {t('studio.videos.kling')}
            </p>
          )}
          {model?.provider_name === 'Google Cloud' && (
            <p className="text-xs leading-relaxed text-fg-muted">
              {t('studio.videos.google')}
            </p>
          )}
        </div>
        <div className="space-y-space-xs">
          <Label htmlFor="video-prompt">{t('studio.videos.prompt')}</Label>
          <Textarea
            id="video-prompt"
            required
            rows={4}
            className="resize-y leading-relaxed"
            value={draft.prompt}
            onChange={(event) => change({ prompt: event.target.value })}
            maxLength={2000}
            placeholder={t('studio.videos.hint')}
            onKeyDown={(event) => {
              if (
                event.key === 'Enter' &&
                !event.shiftKey &&
                !event.nativeEvent.isComposing &&
                event.keyCode !== 229
              ) {
                event.preventDefault()
                if (!event.repeat) event.currentTarget.form?.requestSubmit()
              }
            }}
          />
        </div>
        {(model || draft.frame_id) && (
          <FrameField
            id={draft.frame_id}
            onChange={(frame_id) => change({ frame_id })}
            setBusy={setBusy}
          />
        )}
        <div className="media-workspace-options grid gap-space-base">
          <div className="min-w-0 space-y-space-xs">
            <Label htmlFor="video-duration">{t('studio.videos.length')}</Label>
            <SelectWithSearch
              id="video-duration"
              value={String(draft.seconds)}
              options={[5, 10].map((value) => ({
                value: String(value),
                label: t('studio.videos.seconds', { value }),
              }))}
              onChange={(value) => change({ seconds: value === '10' ? 10 : 5 })}
            />
          </div>
          <div className="min-w-0 space-y-space-xs">
            <Label htmlFor="video-size">
              {t(
                frameRatio
                  ? 'studio.videos.resolution'
                  : 'studio.videos.orientation',
              )}
            </Label>
            <SelectWithSearch
              id="video-size"
              value={draft.size}
              options={sizes
                .filter(
                  (value) =>
                    !frameRatio || isPortrait(value) === isPortrait(draft.size),
                )
                .map((value) => {
                  const portrait = isPortrait(value)
                  const shape = t(
                    portrait
                      ? 'studio.videos.portrait'
                      : 'studio.videos.landscape',
                  )
                  const resolution = videoResolution(value)
                  return {
                    value,
                    label: frameRatio
                      ? resolution
                      : kling
                        ? shape + ' · ' + resolution
                        : shape,
                  }
                })}
              onChange={(value) => {
                const size = sizes.find((item) => item === value)
                if (size) change({ size })
              }}
            />
          </div>
        </div>
      </fieldset>
      <Button
        type="submit"
        className="w-full"
        size="lg"
        disabled={!canSubmit}
        loading={create.isPending}
        onClick={(event) => {
          if (event.detail > 1) event.preventDefault()
        }}
      >
        <Clapperboard />
        {t('studio.videos.generate')}
      </Button>
      {duplicate ? (
        <output className="block text-sm text-warning-fg">
          {t('studio.videos.' + duplicate.status)}
        </output>
      ) : note === 'studio.videos.received' ? (
        <output className="block text-sm text-fg-muted">{t(note)}</output>
      ) : (
        note && (
          <p className="text-sm text-danger-fg" role="alert">
            {t(note)}
          </p>
        )
      )}
    </form>
  )
}

export function VideosPage() {
  const history = useVideoHistory()
  const inFlight =
    history.data?.pages.flatMap((page) => page.items.filter(awaitingVideo)) ??
    []

  return (
    <MediaWorkspace kind="videos">
      {(frame) => (
        <div className="media-workspace-columns">
          <aside className="media-workspace-controls">
            <VideoForm
              frame={frame}
              inFlight={inFlight}
              checking={history.isPending}
            />
          </aside>
          <VideoHistory history={history} />
        </div>
      )}
    </MediaWorkspace>
  )
}

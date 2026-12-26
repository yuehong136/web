import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowUpRight, Clapperboard, Undo2 } from 'lucide-react'
import { awaitingVideo, videoResolution, videoSizes } from '@/api/videos'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { SelectWithSearch } from '@/components/ui/select-with-search'
import { MediaWorkspace } from '@/components/page-templates/media-workspace'
import { useVideoHistory } from '@/hooks/use-video-request'
import { ROUTES } from '@/constants'
import { FrameField } from './frame-field'
import type { Draft } from './film-draft'
import { useVideoDraft, type VideoDraft } from './use-video-draft'
import { VideoHistory } from './video-history'

function isPortrait(size: Draft['size']) {
  const [width, height] = size.split('x').map(Number)
  return height > width
}

function VideoForm({ form }: { form: VideoDraft }) {
  const { t } = useTranslation()
  const {
    inventory,
    models,
    model,
    sizes,
    draft,
    change,
    note,
    duplicate,
    disabled,
    upload,
    setUpload,
    promptRef,
    canSubmit,
    send,
    sending,
    restore,
  } = form
  const kling = model?.provider_name === 'Kling'
  const frameRatio = kling && !!draft.frame_id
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
          <div className="flex items-center justify-between gap-space-sm">
            <Label htmlFor="video-prompt">{t('studio.videos.prompt')}</Label>
            {restore && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={upload === 'running'}
                onClick={restore}
              >
                <Undo2 />
                {t('studio.images.restoreDraft')}
              </Button>
            )}
          </div>
          <Textarea
            id="video-prompt"
            ref={promptRef}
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
            upload={upload}
            setUpload={setUpload}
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
        loading={sending}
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
      ) : note === 'studio.videos.received' ||
        note === 'studio.videos.reused' ? (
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

function VideoWorkspace({ frame }: { frame: string | null }) {
  const history = useVideoHistory()
  const inFlight =
    history.data?.pages.flatMap((page) => page.items.filter(awaitingVideo)) ??
    []
  const form = useVideoDraft({ frame, inFlight, checking: history.isPending })
  return (
    <div className="media-workspace-columns">
      <aside className="media-workspace-controls">
        <VideoForm form={form} />
      </aside>
      <VideoHistory
        history={history}
        reuse={form.disabled ? undefined : form.reuse}
      />
    </div>
  )
}

export function VideosPage() {
  return (
    <MediaWorkspace kind="videos">
      {(frame) => <VideoWorkspace frame={frame} />}
    </MediaWorkspace>
  )
}

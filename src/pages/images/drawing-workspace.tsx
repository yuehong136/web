import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowUp, ImagePlus, Layers, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { lazyPanel } from '@/components/ui/lazy-panel'
import { FinishedImagePicker } from '@/pages/images/finished-image-picker'
import { BranchTag } from '@/pages/images/work-entry'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Form } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { InputGroupTextarea } from '@/components/ui/input-group'
import type { HeldPicture } from '@/pages/images/artwork'
import { DrawingOptions, ModelPicker } from '@/pages/images/drawing-options'
import { Gallery } from '@/pages/images/gallery'
import { ReferenceDrop } from '@/pages/images/reference-drop'
import { References } from '@/pages/images/references'
import { useDrawing, type Drawing } from '@/pages/images/use-drawing'
import { imageTypes } from '@/pages/images/use-reference-uploads'
import '@/components/patterns/chat/prompt-input.css'
import '@/components/patterns/chat/tide-composer.css'
import '@/pages/images/drawing.css'

const VersionStudio = lazyPanel(async () => ({
  default: (await import('@/pages/images/version-studio')).VersionStudio,
}))

function Composer({
  drawing,
  held,
  release,
}: {
  drawing: Drawing
  held?: HeldPicture
  release: () => void
}) {
  const { t } = useTranslation()
  const {
    form,
    model,
    refs,
    layers,
    disabled,
    uploads,
    max,
    mask,
    limits,
    issue,
    message,
  } = drawing
  const input = useRef<HTMLInputElement>(null)
  const field = form.register('prompt')
  const work = drawing.binding.parent?.artwork_id ?? drawing.binding.root
  const action = t(
    layers
      ? 'studio.images.layers'
      : refs.length && !drawing.referencesOnly
        ? 'studio.images.edit'
        : 'studio.images.create',
  )
  const uploadTitle = t('studio.images.addHint', { max })
  return (
    <Form {...form}>
      <form
        className="drawing-composer tide-composer"
        onChange={() => drawing.setMessage('')}
        onSubmit={(event) => {
          event.preventDefault()
          drawing.request()
        }}
      >
        <div className="drawing-input-panel prompt-input">
          {work && drawing.studio.caps?.write && (
            <BranchTag work={work} drawing={drawing} />
          )}
          {(drawing.previous ||
            drawing.dropped.length > 0 ||
            drawing.recipient ||
            layers) && (
            <div className="flex flex-wrap items-center justify-between gap-space-xs px-space-xs text-xs text-fg-muted">
              {layers && (
                <span className="inline-flex items-center gap-space-xs text-accent-fg">
                  <Layers className="size-icon-sm" />
                  {t('studio.images.layerHint')}
                </span>
              )}
              {drawing.recipient && (
                <output>
                  {t('studio.images.recipient', {
                    provider: drawing.recipient,
                    count: refs.length,
                  })}
                </output>
              )}
              {drawing.dropped.length > 0 && (
                <output>
                  {t('studio.images.dropped', {
                    names: drawing.dropped
                      .map((key) => t('flow.imageGenerationParams.' + key, key))
                      .join(' · '),
                  })}
                </output>
              )}
              {drawing.previous && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="ml-auto text-xs"
                  disabled={disabled}
                  onClick={drawing.restore}
                >
                  <Undo2 />
                  {t('studio.images.restoreDraft')}
                </Button>
              )}
            </div>
          )}
          <References
            ids={refs}
            referencesOnly={drawing.referencesOnly}
            mask={mask}
            max={max}
            masked={limits.masked}
            disabled={disabled}
            uploads={uploads}
            reorder={drawing.reorder}
            edit={() => void drawing.select(refs[0], false)}
            clear={() => {
              form.setValue('mask_file_id', null)
              drawing.setMessage('')
            }}
          />
          <InputGroupTextarea
            {...field}
            id="drawing-prompt"
            aria-label={t('studio.images.prompt')}
            placeholder={t(
              layers
                ? 'studio.images.splitHint'
                : refs.length
                  ? 'studio.images.editHint'
                  : 'studio.images.hint',
            )}
            required={!layers}
            maxLength={32000}
            disabled={drawing.pending}
            rows={2}
            className="drawing-prompt px-space-xs py-space-xs leading-relaxed focus:ring-0"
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
          <div className="drawing-toolbar">
            {max > 0 && (
              <>
                <div hidden>
                  <Input
                    type="file"
                    ref={input}
                    multiple
                    accept={(
                      drawing.inputLimits?.mime_types ?? imageTypes
                    ).join(',')}
                    aria-label={t('studio.images.references')}
                    onChange={(event) => {
                      const files = Array.from(event.target.files ?? [])
                      event.target.value = ''
                      if (!disabled) uploads.add(files)
                    }}
                  />
                </div>
                <Button
                  type="button"
                  size="icon"
                  variant="secondary"
                  className="rounded-radius-lg"
                  aria-label={t('studio.images.add')}
                  title={
                    refs.length >= max
                      ? t('studio.images.limit', { max })
                      : uploadTitle
                  }
                  disabled={disabled || refs.length >= max}
                  onClick={() => input.current?.click()}
                >
                  <ImagePlus />
                </Button>
                <FinishedImagePicker
                  purpose="export"
                  disabled={disabled || refs.length >= max}
                  exclude={refs}
                  onSelect={(file, source) => drawing.add([file], source)}
                />
              </>
            )}
            <div className="drawing-picker">
              <ModelPicker
                inventory={drawing.inventory}
                models={drawing.models}
                model={model}
                disabled={disabled}
                change={drawing.change}
              />
            </div>
            {model && (
              <DrawingOptions
                key={model.id}
                model={model}
                parameters={drawing.parameters}
                exact={drawing.exact}
                setExact={drawing.setExact}
                toggleLayers={drawing.toggleLayers}
                resetOptions={drawing.resetOptions}
                editing={!!refs.length}
                referenceHelp={drawing.referenceHelp}
                layers={layers}
                disabled={disabled}
              />
            )}
            <Button
              type="submit"
              className="drawing-submit ml-auto rounded-radius-lg"
              disabled={drawing.cannotSubmit}
              aria-label={action}
              title={action}
              loading={drawing.pending}
              onClick={(event) => {
                if (event.detail > 1) event.preventDefault()
              }}
            >
              <span>{action}</span>
              {!drawing.pending && (layers ? <Layers /> : <ArrowUp />)}
            </Button>
          </div>
          {issue &&
            !(
              layers &&
              refs.length !== 1 &&
              issue === t('studio.images.layerHint')
            ) && (
              <p role="alert" className="px-space-xs text-xs text-warning-fg">
                {issue}
              </p>
            )}
          {drawing.loadingEditor && (
            <output className="text-xs text-fg-muted">
              {t('studio.images.loadingEditor')}
            </output>
          )}
          {message && (
            <p
              role={message === 'received' ? 'status' : 'alert'}
              className={
                message === 'received'
                  ? 'sr-only'
                  : 'px-space-xs text-xs text-danger-fg'
              }
            >
              {message === 'referenceLimits'
                ? drawing.referenceHelp
                : t('studio.images.' + message, { max })}
            </p>
          )}
        </div>
        {held && (
          <ReferenceDrop drawing={drawing} held={held} release={release} />
        )}
      </form>
    </Form>
  )
}

function DrawingDialogs({ drawing }: { drawing: Drawing }) {
  const { t } = useTranslation()
  const { editor, confirmSplit } = drawing
  const options = confirmSplit?.params.layer_decomposition_options
  const recognition =
    options &&
    typeof options === 'object' &&
    'text_recognition' in options &&
    options.text_recognition === true
  const receipt = t('studio.images.splitCharge', {
    max: drawing.splitMax,
    model: drawing.model?.name,
  })
  return (
    <>
      <ConfirmDialog
        open={!!drawing.replace}
        onOpenChange={(open) => {
          if (!open) drawing.setReplace(undefined)
        }}
        title={t('studio.images.changeBase')}
        description={t('studio.images.resetMask')}
        confirmLabel={t('studio.images.changeBase')}
        onConfirm={drawing.confirmReorder}
      />
      <ConfirmDialog
        open={!!confirmSplit}
        onOpenChange={(open) => {
          if (!open) drawing.setConfirmSplit(undefined)
        }}
        title={t('studio.images.splitConfirm')}
        description={
          recognition
            ? [
                receipt,
                t(
                  drawing.studio.caps?.text_suggestions
                    ? 'studio.images.work.recognition'
                    : 'studio.images.work.recognitionOff',
                ),
              ].join(' ')
            : receipt
        }
        confirmLabel={t('studio.images.layers')}
        pending={drawing.pending}
        onConfirm={() => {
          if (confirmSplit) void drawing.send(confirmSplit)
        }}
      />
      {editor && (
        <editor.Editor
          fileId={editor.fileId}
          initialMaskId={
            editor.newBase ? undefined : (drawing.mask ?? undefined)
          }
          onClose={() => drawing.setEditor(undefined)}
          onConfirm={drawing.confirmMask}
        />
      )}
    </>
  )
}

export function DrawingWorkspace({ reference }: { reference: string | null }) {
  const { t } = useTranslation()
  const drawing = useDrawing(reference)
  const [dragging, setDragging] = useState(false)
  const [held, setHeld] = useState<HeldPicture>()
  return (
    <div
      className="relative flex min-h-0 flex-1 flex-col"
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes('Files')) return
        event.preventDefault()
        if (!(
          event.target instanceof Node &&
          event.currentTarget.contains(event.target)
        ))
          return
        if (!drawing.disabled) setDragging(true)
      }}
      onDragLeave={(event) => {
        if (!(
          event.relatedTarget instanceof Node &&
          event.currentTarget.contains(event.relatedTarget)
        ))
          setDragging(false)
      }}
      onDrop={(event) => {
        event.preventDefault()
        setDragging(false)
        if (!(
          event.target instanceof Node &&
          event.currentTarget.contains(event.target)
        ))
          return
        if (!drawing.disabled)
          drawing.uploads.add(Array.from(event.dataTransfer.files))
      }}
      onPaste={(event) => {
        if (!(
          event.target instanceof Node &&
          event.currentTarget.contains(event.target)
        ))
          return
        const files = Array.from(event.clipboardData.files)
        if (!files.length || drawing.disabled) return
        event.preventDefault()
        drawing.uploads.add(files)
      }}
    >
      <Gallery drawing={drawing} hold={setHeld} />
      <Composer
        drawing={drawing}
        held={held}
        release={() => setHeld(undefined)}
      />
      {drawing.studio.target && drawing.studio.caps && (
        <VersionStudio
          key={drawing.studio.target.artwork_id}
          drawing={drawing}
          target={drawing.studio.target}
          support={drawing.studio.caps}
        />
      )}
      <DrawingDialogs drawing={drawing} />
      {dragging && (
        <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center rounded-radius-xl border-2 border-dashed border-accent-line bg-surface text-sm font-medium text-accent-fg">
          {t('studio.images.drop')}
        </div>
      )}
    </div>
  )
}

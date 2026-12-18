import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { v4 as uuid } from 'uuid'
import { ImagePlus, PencilLine, X } from 'lucide-react'
import { APIError } from '@/api/client'
import { isImagePending, type ImageBatch } from '@/api/image-generations'
import {
  useImageBatch,
  useSubmitImage,
  useUploadImage,
} from '@/hooks/use-image-generation-request'
import { useTenantModels } from '@/hooks/use-model-provider-request'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { lazyPanel } from '@/components/ui/lazy-panel'
import {
  ModalContent,
  ModalDescription,
  ModalRoot,
  ModalTitle,
} from '@/components/ui/modal-primitives'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import {
  billingWarning,
  exceedsWanPrompt,
  referenceLimits,
} from '@/components/image-editor/image-limits'
import { DocumentImage } from '@/components/knowledge/document-image'
import { ROUTES } from '@/constants'
import type { ImageDraft, SendImage } from '@/pages/home/utils/chat-images'

const SelectionEditor = lazyPanel(async () => ({
  default: (await import('@/components/image-editor/selection-editor'))
    .SelectionEditor,
}))

interface Active {
  batch: ImageBatch
  resolve: (value?: ImageBatch) => void
}

// Keep the shared text/image submit gate until the *observed* terminal state.
// Ending observation only releases the local gate. A queued job may still run.
function useChatImageJob() {
  const submit = useSubmitImage()
  const [active, setActive] = useState<Active>()
  const detail = useImageBatch(active?.batch.id)
  const waiting = useRef<Active | undefined>(undefined)
  useEffect(() => () => waiting.current?.resolve(), [])
  useEffect(() => {
    const result = detail.data
    if (active && result && !isImagePending(result)) {
      active.resolve(result)
    }
  }, [active, detail.data])
  async function observe(batch: ImageBatch, signal: AbortSignal) {
    if (!isImagePending(batch)) return batch
    if (signal.aborted) return
    return new Promise<ImageBatch | undefined>((finish) => {
      const stop = () => job.resolve()
      const job: Active = {
        batch,
        resolve: (value) => {
          signal.removeEventListener('abort', stop)
          if (waiting.current !== job) return
          waiting.current = undefined
          setActive(undefined)
          finish(value)
        },
      }
      signal.addEventListener('abort', stop, { once: true })
      waiting.current = job
      setActive(job)
    })
  }
  return { submit, observe, active, detail }
}

type ErrorKey =
  | 'uploadFailed'
  | 'submitFailed'
  | 'failed'
  | 'unknown'
  | 'delivery_failed'
  | 'busy'
  | 'notConfirmed'
  | 'unavailable'
interface Props {
  initialPrompt: string
  draft: ImageDraft
  sendImage: SendImage
  onClose: () => void
  onSent: (session: string | null) => void
}

export function ChatImageComposer({
  initialPrompt,
  draft,
  sendImage,
  onClose,
  onSent,
}: Props) {
  const { t } = useTranslation()
  const models = useTenantModels()
  const upload = useUploadImage()
  const { submit, observe, active, detail } = useChatImageJob()
  const [prompt, setPrompt] = useState(initialPrompt)
  const [reference, setReference] = useState(draft.reference)
  const [mask, setMask] = useState<string>()
  const [editing, setEditing] = useState(false)
  const [selected, setSelected] = useState<string>()
  const [error, setError] = useState<ErrorKey>()
  const [sending, setSending] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const attempt = useRef<{ key: string; id: string } | null>(null)
  const available = (models.data ?? []).filter(
    (row) =>
      row.effective_status === 'active' &&
      row.model_types.includes('image_generation'),
  )
  const canEdit = (row: (typeof available)[number]) =>
    referenceLimits(row).max > 0
  const model = selected
    ? available.find((row) => row.id === selected)
    : (reference && available.find(canEdit)) || available[0]
  const locked = sending || upload.isPending
  const supported = !!model && canEdit(model)
  const limits = referenceLimits(model)
  // Chat accepts one reference. Recheck its mask slot after catalogue updates.
  const invalidReference =
    (!!reference && !supported) || (!!mask && !limits.masked)
  const tooLong = exceedsWanPrompt(model?.provider_name, prompt)
  const blocked = tooLong || error === 'unknown' || error === 'delivery_failed'
  const changeReference = (id?: string) => {
    setReference(id)
    setMask(undefined)
    setError(undefined)
  }
  const uploadReference = async (image: File) => {
    setError(undefined)
    try {
      const uploaded = await upload.mutateAsync(image)
      if (
        !/^[a-f0-9]{32}$/.test(uploaded.id) ||
        !['image/png', 'image/jpeg', 'image/webp'].includes(uploaded.mime_type)
      ) {
        setError('uploadFailed')
        return
      }
      changeReference(uploaded.id)
    } catch {
      setError('uploadFailed')
    }
  }
  async function generate() {
    const text = prompt.trim()
    if (
      locked ||
      blocked ||
      !model ||
      invalidReference ||
      !text ||
      models.isError ||
      models.isPending
    )
      return
    const payload = {
      prompt: text,
      model_id: model.id,
      ...(reference ? { image_ids: [reference] } : {}),
      ...(mask ? { mask_file_id: mask } : {}),
    }
    const request = sendImage(text, async (target, signal) => {
      const key = JSON.stringify({ ...payload, ...target })
      if (attempt.current?.key !== key) attempt.current = { key, id: uuid() }
      const request_id = attempt.current.id
      const first = await submit.mutateAsync({
        ...target,
        ...payload,
        source: 'chat',
        request_id,
      })
      if (signal.aborted) return
      const result = await observe(first, signal)
      if (!result || signal.aborted) return
      if (
        result.request_id !== request_id ||
        result.chat_id !== first.chat_id ||
        result.session_id !== first.session_id ||
        result.model_id !== first.model_id ||
        result.source !== 'chat'
      ) {
        setError('notConfirmed')
        return
      }
      const warning = billingWarning(result)
      if (warning) {
        setError(warning)
        return
      }
      if (result.state === 'failed') {
        attempt.current = null
        setError('failed')
        return
      }
      if (result.state !== 'succeeded') {
        setError('unknown')
        return
      }
      onSent(result.session_id)
      return result
    })
    if (request === false) {
      setError('unavailable')
      return
    }
    setError(undefined)
    setSending(true)
    try {
      await request
    } catch (reason) {
      setError(
        reason instanceof APIError && reason.status === 429
          ? 'busy'
          : reason instanceof APIError && reason.status < 500
            ? 'submitFailed'
            : 'notConfirmed',
      )
    } finally {
      setSending(false)
    }
  }
  const progress = active
    ? detail.isError
      ? 'offline'
      : (detail.data ?? active.batch).state === 'running'
        ? 'running'
        : 'queued'
    : 'preparing'
  return (
    <ModalRoot
      open
      disablePointerDismissal
      onOpenChange={(open) => {
        if (!open && !locked) onClose()
      }}
    >
      <ModalContent className="max-w-lg p-space-lg">
        <header className="flex items-start justify-between gap-space-sm">
          <div>
            <ModalTitle className="text-lg font-semibold">
              {t(reference ? 'home.images.edit' : 'home.images.title')}
            </ModalTitle>
            <ModalDescription className="mt-space-xs text-sm text-fg-muted">
              {t('home.images.hint')}
            </ModalDescription>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t('common.close')}
            disabled={locked}
            onClick={onClose}
          >
            <X />
          </Button>
        </header>
        <div className="mt-space-lg grid gap-space-md">
          {models.isPending ? (
            <output>{t('common.loading')}</output>
          ) : models.isError ? (
            <div role="alert">
              {t('common.modelPicker.loadFailed')}{' '}
              <Button
                type="button"
                variant="link"
                onClick={() => void models.refetch()}
              >
                {t('common.retry')}
              </Button>
            </div>
          ) : !available.length ? (
            <div className="grid justify-items-start gap-space-sm text-sm">
              <p>{t('home.images.empty')}</p>
              <Button asChild variant="outline">
                <Link to={ROUTES.SETTINGS_MODEL_PROVIDERS}>
                  {t('home.images.configure')}
                </Link>
              </Button>
            </div>
          ) : (
            <>
              <Select
                disabled={locked}
                value={model?.id ?? ''}
                onValueChange={(id) => {
                  setSelected(id)
                  setMask(undefined)
                  setError(undefined)
                }}
              >
                <SelectTrigger aria-label={t('home.images.model')}>
                  <SelectValue placeholder={t('home.images.model')} />
                </SelectTrigger>
                <SelectContent>
                  {available.map((row) => (
                    <SelectItem key={row.id} value={row.id}>
                      {row.name} · {row.instance_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Textarea
                rows={4}
                maxLength={32000}
                aria-label={t('home.images.prompt')}
                placeholder={t(
                  reference ? 'home.images.change' : 'home.images.describe',
                )}
                disabled={locked}
                value={prompt}
                onChange={(event) => {
                  setPrompt(event.target.value)
                  setError(undefined)
                }}
              />
              {reference ? (
                <div className="flex flex-wrap items-center gap-space-sm">
                  <DocumentImage
                    source={{ kind: 'runtime', fileId: reference }}
                    alt={t('home.images.reference')}
                    className="size-16 rounded-radius-md border border-line object-contain"
                  />
                  {limits.masked > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={locked}
                      onClick={() => setEditing(true)}
                    >
                      <PencilLine />
                      {t(mask ? 'home.images.adjust' : 'home.images.select')}
                    </Button>
                  )}
                  {mask && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={locked}
                      onClick={() => {
                        setMask(undefined)
                        setError(undefined)
                      }}
                    >
                      {t('home.images.clearMask')}
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    disabled={locked}
                    aria-label={t('home.images.remove')}
                    onClick={() => changeReference()}
                  >
                    <X />
                  </Button>
                  {limits.masked > 0 && limits.masked < limits.max && (
                    <p className="text-xs text-fg-muted">
                      {t('home.images.selectionLimit', { max: limits.masked })}
                    </p>
                  )}
                  {invalidReference && (
                    <p role="alert" className="text-sm text-danger-fg">
                      {t('home.images.unsupported')}
                    </p>
                  )}
                </div>
              ) : supported ? (
                <div>
                  <Input
                    ref={file}
                    className="hidden"
                    type="file"
                    accept="image/jpeg,image/webp,image/png"
                    disabled={locked}
                    onChange={(event) => {
                      const image = event.target.files?.[0]
                      event.target.value = ''
                      if (image) void uploadReference(image)
                    }}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={locked}
                    loading={upload.isPending}
                    onClick={() => file.current?.click()}
                  >
                    <ImagePlus />
                    {t('home.images.upload')}
                  </Button>
                </div>
              ) : null}
            </>
          )}
          {sending && (
            <output className="text-sm text-fg-muted">
              {t(`home.images.${progress}`)} {t('home.images.wait')}
            </output>
          )}
          {active && detail.isError && (
            <Button
              type="button"
              variant="outline"
              onClick={() => void detail.refetch()}
            >
              {t('home.images.refresh')}
            </Button>
          )}
          {(tooLong || error) && (
            <p role="alert" className="text-sm text-danger-fg">
              {tooLong
                ? t('studio.images.wanPrompt')
                : t(`home.images.${error}`)}
            </p>
          )}
          <footer className="flex flex-wrap items-center justify-between gap-space-sm">
            <Link
              className="text-sm text-accent-fg hover:underline"
              to={ROUTES.IMAGES}
            >
              {t('home.images.gallery')}
            </Link>
            <div className="flex gap-space-xs">
              {active && (
                <Button type="button" variant="ghost" onClick={onClose}>
                  {t('home.images.stop')}
                </Button>
              )}
              {!!available.length && !models.isError && (
                <Button
                  type="button"
                  disabled={
                    locked ||
                    !prompt.trim() ||
                    !model ||
                    invalidReference ||
                    blocked
                  }
                  loading={sending}
                  onClick={() => void generate()}
                >
                  {t('home.images.submit')}
                </Button>
              )}
            </div>
          </footer>
        </div>
        {editing && reference && limits.masked > 0 && (
          <SelectionEditor
            fileId={reference}
            initialMaskId={mask}
            onClose={() => setEditing(false)}
            onConfirm={async (value) => {
              const uploaded = await upload.mutateAsync(value)
              setMask(uploaded.id)
              setError(undefined)
            }}
          />
        )}
      </ModalContent>
    </ModalRoot>
  )
}

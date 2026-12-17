import { useRef, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { ArrowUpRight, ChevronDown, WandSparkles } from 'lucide-react'
import { APIError } from '@/api/client'
import type { ImageBatch } from '@/api/image-generations'
import {
  referenceLimits,
  exceedsWanPrompt,
} from '@/components/image-editor/image-limits'
import { Switch } from '@/components/ui/switch'
import { ParameterField } from '@/components/image-editor/parameter-field'
import { Form } from '@/components/ui/form'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { SelectWithSearch } from '@/components/ui/select-with-search'
import { Textarea } from '@/components/ui/textarea'
import { ROUTES } from '@/constants'
import {
  useSubmitImage,
  useImageGallery,
} from '@/hooks/use-image-generation-request'
import { useTenantModels } from '@/hooks/use-model-provider-request'
import { Gallery } from './gallery'
import { References } from './references'
import {
  canGenerate,
  initialDraft,
  createSubmissionKeys,
  selectedParameters,
  sizeIssue,
  repeatWarning,
  visibleParameters,
  type Draft,
} from './draft'

function submitError(error: unknown) {
  if (error instanceof APIError) {
    switch (error.status) {
      case 404:
        return 'notFound'
      case 409:
        return 'conflict'
      case 422:
        return 'invalid_parameters'
      case 429:
        return 'rateLimit'
    }
  }
  return 'unconfirmed'
}

const basic = [
  'size',
  'n',
  'quality',
  'aspect_ratio',
  'resolution',
  'width',
  'height',
  'image_size',
]
export function DrawingWorkspace({ reference }: { reference: string | null }) {
  const inventory = useTenantModels()
  const gallery = useImageGallery()
  const [exact, setExact] = useState(false)
  const models = inventory.data?.filter(canGenerate) ?? []
  const { t } = useTranslation()
  const form = useForm<Draft>({
    defaultValues: initialDraft(reference, models),
  })
  const { control, register, getValues, setValue, reset } = form
  const [modelId, refs, mask, layers] = useWatch({
    control,
    name: [
      'model_id',
      'image_ids',
      'mask_file_id',
      'params.layer_decomposition',
    ],
  })
  // The catalogue can arrive after the form mounts. Pin its first choice once:
  // a refresh must never silently switch the provider of an existing draft.
  const [initialId, setInitialId] = useState(modelId)
  if (!initialId && models.length)
    setInitialId(initialDraft(reference, models).model_id)
  const model = models.find((item) => item.id === (modelId || initialId))
  const spec = model?.image_generation
  const parameters = visibleParameters(
    spec?.parameters ?? {},
    layers === true,
    refs.length > 0,
    exact,
  )
  const limits = referenceLimits(model)
  const max = mask && spec?.mask_encoding ? limits.masked : limits.max
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(
    reference && !/^[0-9a-f]{32}$/.test(reference) ? 'invalidRef' : '',
  )
  const prompt = useRef<HTMLTextAreaElement>(null)
  const submit = useSubmitImage()
  const [keys] = useState(createSubmissionKeys)
  const lock = useRef(false)
  const disabled = busy || submit.isPending
  const promptField = register('prompt')
  const scrollToForm = () => {
    prompt.current?.focus()
    prompt.current?.scrollIntoView({ block: 'center' })
  }
  const reuse = (batch: ImageBatch) => {
    setExact(batch.params.width != null || batch.params.height != null)
    reset({
      model_id: batch.model_id,
      image_ids: batch.image_ids,
      mask_file_id: batch.mask_file_id,
      params: batch.params,
      prompt: batch.prompt,
    })
    setMessage('')
    scrollToForm()
  }
  const add = (id: string) => {
    const current = getValues('image_ids')
    if (current.length < max && !current.includes(id))
      setValue('image_ids', [...current, id])
    setMessage('')
  }
  const issue = !spec
    ? ''
    : refs.length > max
      ? 'limit'
      : mask && !spec?.mask_encoding
        ? 'unsupported'
        : layers === true && refs.length !== 1
          ? 'layerHint'
          : ''
  const cannotSubmit =
    !model || inventory.isError || disabled || gallery.isPending || !!issue
  const send = async () => {
    if (cannotSubmit || lock.current) return
    const values = getValues()
    const params = selectedParameters(values.params, parameters)
    if (
      params.background === 'transparent' &&
      params.output_format === 'jpeg'
    ) {
      setMessage('transparency')
      return
    }
    const draft: Draft = {
      ...values,
      params,
      model_id: model.id,
      prompt: values.prompt.trim(),
    }
    if (exceedsWanPrompt(model.provider_name, draft.prompt)) {
      setMessage('wanPrompt')
      prompt.current?.focus()
      return
    }
    if (!draft.prompt && !layers) {
      prompt.current?.focus()
      return
    }
    const warning =
      sizeIssue(model.provider_name, params, refs.length > 0, exact) ??
      repeatWarning(
        draft,
        gallery.data?.pages.flatMap((page) => page.items) ?? [],
      )
    if (warning) {
      setMessage(warning)
      return
    }
    lock.current = true
    setMessage('')
    try {
      await submit.mutateAsync(keys.request(draft))
      keys.confirm(draft)
      setMessage('received')
    } catch (error) {
      setMessage(submitError(error))
    } finally {
      lock.current = false
    }
  }
  const renderParameter = ([name, parameter]: [
    string,
    (typeof parameters)[string],
  ]) => (
    <ParameterField
      key={model?.id + name}
      provider={model?.provider_name ?? ''}
      path={'params.' + name}
      name={name}
      parameter={parameter}
    />
  )
  const advanced = Object.entries(parameters).filter(
    ([key]) => !basic.includes(key),
  )
  return (
    <div className="mx-auto grid min-h-full max-w-screen-2xl grid-cols-1 content-start @3xl:grid-cols-[minmax(20rem,34%)_minmax(0,1fr)]">
      <aside className="min-w-0 border-b border-line-subtle bg-surface @3xl:sticky @3xl:top-0 @3xl:h-full @3xl:max-h-[calc(100dvh-5rem)] @3xl:overflow-y-auto @3xl:border-r @3xl:border-b-0">
        <Form {...form}>
          <form
            onChange={() => setMessage('')}
            className="space-y-space-base p-space-lg"
            onSubmit={(event) => {
              event.preventDefault()
              void send()
            }}
          >
            <fieldset
              disabled={disabled}
              className="min-w-0 space-y-space-base"
            >
              <div className="space-y-space-xs">
                <Label className="text-sm font-medium" htmlFor="drawing-model">
                  {t('flow.imageGenerationModel')}
                </Label>
                {inventory.isPending ? (
                  <output className="text-sm text-fg-muted">
                    {t('common.loading')}
                  </output>
                ) : inventory.isError ? (
                  <div role="alert" className="text-sm text-danger-fg">
                    {t('studio.images.modelsError')}{' '}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void inventory.refetch()}
                    >
                      {t('common.retry')}
                    </Button>
                  </div>
                ) : models.length > 0 ? (
                  <>
                    <SelectWithSearch
                      id="drawing-model"
                      ariaLabel={t('flow.imageGenerationModel')}
                      value={model?.id ?? ''}
                      placeholder={t('flow.selectModel')}
                      options={models.map((item) => ({
                        value: item.id,
                        label: item.name,
                        description:
                          item.provider_name + ' · ' + item.instance_name,
                      }))}
                      onChange={(next) => {
                        if (next !== model?.id) {
                          setExact(false)
                          reset({ ...getValues(), model_id: next, params: {} })
                          setMessage('')
                        }
                      }}
                    />
                    {!model && (
                      <p role="alert" className="text-sm text-warning-fg">
                        {t('studio.images.missing')}
                      </p>
                    )}
                  </>
                ) : (
                  <div className="rounded-radius-md bg-fill-muted p-space-sm text-sm text-fg-muted">
                    <p>{t('flow.noImageModels')}</p>
                    <Button type="button" size="sm" variant="link" asChild>
                      <Link to={ROUTES.SETTINGS_MODEL_PROVIDERS}>
                        {t('studio.images.configure')}
                        <ArrowUpRight />
                      </Link>
                    </Button>
                  </div>
                )}
              </div>
              <div className="space-y-space-xs">
                <Label className="text-sm font-medium" htmlFor="drawing-prompt">
                  {t('studio.images.prompt')}
                </Label>
                <Textarea
                  {...promptField}
                  ref={(element) => {
                    promptField.ref(element)
                    prompt.current = element
                  }}
                  id="drawing-prompt"
                  required={!layers}
                  maxLength={32000}
                  rows={5}
                  className="resize-y leading-relaxed"
                  placeholder={t('studio.images.hint')}
                  onKeyDown={(event) => {
                    if (
                      event.key === 'Enter' &&
                      !event.shiftKey &&
                      !event.nativeEvent.isComposing &&
                      event.keyCode !== 229
                    ) {
                      event.preventDefault()
                      if (!event.repeat)
                        event.currentTarget.form?.requestSubmit()
                    }
                  }}
                />
              </div>
              {(max > 0 || refs.length > 0) && (
                <References
                  ids={refs}
                  max={max}
                  mask={mask}
                  limits={limits}
                  add={add}
                  setBusy={setBusy}
                  setMask={(id) => setValue('mask_file_id', id)}
                  remove={(index) => {
                    setValue(
                      'image_ids',
                      refs.filter((_, i) => i !== index),
                    )
                    if (index === 0) setValue('mask_file_id', null)
                  }}
                />
              )}
              {spec?.parameters.resolution &&
                spec.parameters.width &&
                spec.parameters.height && (
                  <div className="flex items-center justify-between gap-space-sm">
                    <Label htmlFor="drawing-exact">
                      {t('studio.images.exact')}
                    </Label>
                    <Switch
                      id="drawing-exact"
                      size="sm"
                      checked={exact}
                      onCheckedChange={(value) => {
                        setExact(value)
                        setMessage('')
                      }}
                    />
                  </div>
                )}
              <div className="grid grid-cols-2 gap-space-sm [&>*]:min-w-0">
                {Object.entries(parameters)
                  .filter(([key]) => basic.includes(key))
                  .map(renderParameter)}
              </div>
              {model?.provider_name === 'Tongyi-Qianwen' && (
                <p className="text-xs text-fg-muted">
                  {t(
                    refs.length
                      ? 'studio.images.wanEdit'
                      : 'studio.images.wanSize',
                  )}
                </p>
              )}
              {advanced.length > 0 && (
                <details className="group border-t border-line-subtle">
                  <summary className="flex cursor-pointer list-none items-center justify-between py-space-sm text-sm font-medium">
                    {t('studio.images.advanced')}
                    <ChevronDown className="size-icon-sm group-open:rotate-180" />
                  </summary>
                  <div className="space-y-space-base pt-space-xs">
                    {advanced.map(renderParameter)}
                  </div>
                </details>
              )}
            </fieldset>
            {layers === true && !issue && (
              <p className="text-xs text-fg-muted">
                {t('studio.images.layerHint')}
              </p>
            )}
            {issue && (
              <p role="alert" className="text-sm text-warning-fg">
                {t('studio.images.' + issue, { max })}
              </p>
            )}
            <Button
              type="submit"
              onClick={(event) => {
                if (event.detail > 1) event.preventDefault()
              }}
              className="w-full"
              size="lg"
              disabled={cannotSubmit}
              loading={submit.isPending}
            >
              <WandSparkles />
              {t(
                layers
                  ? 'studio.images.layers'
                  : refs.length
                    ? 'studio.images.edit'
                    : 'studio.images.create',
              )}
            </Button>
            {message && (
              <p
                role={message === 'received' ? 'status' : 'alert'}
                className={
                  message === 'received'
                    ? 'text-sm text-fg-muted'
                    : 'text-sm text-danger-fg'
                }
              >
                {t('studio.images.' + message)}
              </p>
            )}
          </form>
        </Form>
      </aside>
      <Gallery
        gallery={gallery}
        disabled={disabled}
        max={max}
        selected={refs}
        onReuse={reuse}
        onAttach={(id) => {
          add(id)
          scrollToForm()
        }}
      />
    </div>
  )
}

import { useRef, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { APIError } from '@/api/client'
import type { VersionSource } from '@/api/image-artworks'
import { useArtworkEntry } from '@/pages/images/use-artwork-entry'
import {
  updatedBinding,
  versionContext,
  type Binding,
} from '@/pages/images/version-binding'
import type { ImageBatch } from '@/api/image-generations'
import {
  referenceLimits,
  exceedsWanPrompt,
} from '@/components/image-editor/image-limits'
import type { SelectionEditor } from '@/components/image-editor/selection-editor'
import {
  useImageGallery,
  useSubmitImage,
  useUploadImage,
} from '@/hooks/use-image-generation-request'
import { useTenantModels } from '@/hooks/use-model-provider-request'
import {
  adaptDraft,
  artworkParameters,
  canGenerate,
  compactParameters,
  createSubmissionKeys,
  editArtwork,
  fitsReference,
  initialDraft,
  invalidParameter,
  modelSizeIssue,
  repeatWarning,
  replaceReferences,
  selectedParameters,
  sizeIssue,
  switchLayerMode,
  type Draft,
  type ImageModel,
} from '@/pages/images/draft'
import { useReferenceUploads } from '@/pages/images/use-reference-uploads'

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

interface EditorTarget {
  Editor: typeof SelectionEditor
  fileId: string
  newBase: boolean
  source?: VersionSource
}
interface Snapshot {
  binding?: Binding
  draft: Draft
  exact: boolean
  dropped?: string[]
  recipient?: string
}

export function useDrawing(reference: string | null) {
  const { t } = useTranslation()
  const studio = useArtworkEntry()
  const [binding, setBinding] = useState<Binding>({})
  const inventory = useTenantModels()
  const gallery = useImageGallery()
  const batches = gallery.data?.pages.flatMap((page) => page.items) ?? []
  const models = inventory.data?.filter(canGenerate) ?? []
  const form = useForm<Draft>({
    defaultValues: initialDraft(reference, models),
  })
  const { control, getValues, reset, setValue } = form
  const [modelId, refs, mask, split] = useWatch({
    control,
    name: [
      'model_id',
      'image_ids',
      'mask_file_id',
      'params.layer_decomposition',
    ],
  })
  // Pin the first choice once even if the inventory arrives after mount.
  const [initialId, setInitialId] = useState(modelId)
  if (!initialId && models.length)
    setInitialId(initialDraft(reference, models).model_id)
  const model = models.find((item) => item.id === (modelId || initialId))
  const spec = model?.image_generation
  const layers =
    split === true &&
    !!spec?.layer_limits &&
    !!spec.parameters.layer_decomposition
  const [exact, setExact] = useState(false)
  const otherSize = useRef<string | undefined>(undefined)
  const parameters = artworkParameters(spec, layers, refs.length > 0, exact)
  const limits = referenceLimits(model)
  const max = layers
    ? 1
    : mask && spec?.mask_encoding
      ? limits.masked
      : limits.max
  const [message, setMessage] = useState(
    reference && !/^[0-9a-f]{32}$/.test(reference) ? 'invalidRef' : '',
  )
  const [dropped, setDropped] = useState<string[]>([])
  const [recipient, setRecipient] = useState<string>()
  const [search, setSearch] = useState<string>()
  const [previous, setPrevious] = useState<Snapshot>()
  const [replace, setReplace] = useState<Snapshot>()
  const [confirmSplit, setConfirmSplit] = useState<Draft>()
  const [editor, setEditor] = useState<EditorTarget>()
  const [loadingEditor, setLoadingEditor] = useState(false)
  const [keys] = useState(createSubmissionKeys)
  const lock = useRef(false)
  const scroll = useRef<HTMLDivElement>(null)
  const submit = useSubmitImage()
  const maskUpload = useUploadImage()
  const focus = () => requestAnimationFrame(() => form.setFocus('prompt'))
  const current = (): Draft => {
    const values = getValues()
    return structuredClone({
      ...values,
      params: compactParameters(values.params),
      model_id: modelId || initialId,
    })
  }
  const apply = (next: Snapshot) => {
    setBinding(next.binding ?? {})
    studio.setLibrary(false)
    setExact(next.exact)
    otherSize.current = undefined
    reset(next.draft)
    setDropped(next.dropped ?? [])
    setRecipient(next.recipient)
    setMessage('')
    focus()
  }
  const prepare = (next: Snapshot, confirmed = false) => {
    if (mask && !confirmed && next.draft.mask_file_id !== mask) {
      setReplace(next)
      return
    }
    const draft = current()
    if (
      draft.prompt ||
      draft.image_ids.length ||
      Object.keys(draft.params).length ||
      exact
    ) {
      setPrevious({ draft, exact, dropped, recipient, binding })
    }
    apply(next)
  }
  const restore = () => {
    if (!previous) return
    apply(previous)
    setPrevious(undefined)
  }
  const newDrawing = () =>
    prepare({
      draft: initialDraft(null, model ? [model] : models),
      exact: false,
    })
  const start = (
    fileId: string,
    maskId: string | null = null,
    source?: VersionSource,
  ) => {
    prepare(
      {
        draft: editArtwork(current(), fileId, maskId),
        exact,
        binding: { parent: source },
      },
      !!maskId,
    )
  }
  const branch = (source: VersionSource, split = false) => {
    const accepts = (candidate: ImageModel) =>
      split
        ? !!candidate.image_generation.layer_limits
        : candidate.image_generation.max_references !== 0
    const target = model && accepts(model) ? model : models.find(accepts)
    if (!target) return
    const draft = initialDraft(null, [target])
    draft.image_ids = [source.file_id]
    if (split)
      draft.params = switchLayerMode(target.image_generation, {}, true).params
    prepare({
      draft,
      exact: false,
      binding: { parent: source },
      recipient:
        target.instance_id !== model?.instance_id
          ? target.provider_name
          : undefined,
    })
  }
  const newRoot = (root: string) => {
    prepare({
      draft: initialDraft(null, model ? [model] : models),
      exact: false,
      binding: { root },
    })
  }
  const reuse = (batch: ImageBatch) => {
    const target = models.find((candidate) => candidate.id === batch.model_id)
    const draft: Draft = {
      model_id: batch.model_id,
      image_ids: [...batch.image_ids],
      mask_file_id: batch.mask_file_id,
      params: structuredClone(batch.params),
      prompt: batch.prompt,
    }
    const adapted = target
      ? adaptDraft(draft, target, batch.provider)
      : { draft, removed: [] }
    prepare({
      draft: adapted.draft,
      exact:
        adapted.draft.params.width != null ||
        adapted.draft.params.height != null,
      dropped: adapted.removed,
      recipient:
        target &&
        target.instance_id !== model?.instance_id &&
        adapted.draft.image_ids.length
          ? target.provider_name
          : undefined,
    })
  }
  const change = (next: ImageModel) => {
    if (next.id === model?.id) return
    const adapted = adaptDraft(current(), next, model?.provider_name)
    prepare({
      binding: updatedBinding(binding, adapted.draft.image_ids),
      draft: adapted.draft,
      exact: exact && !!next.image_generation.parameters.width,
      dropped: adapted.removed,
      recipient:
        refs.length && next.instance_id !== model?.instance_id
          ? next.provider_name
          : recipient,
    })
  }
  const toggleLayers = (enabled: boolean) => {
    if (!spec?.layer_limits || enabled === layers) return
    const next = switchLayerMode(
      spec,
      getValues('params'),
      enabled,
      otherSize.current,
    )
    otherSize.current = next.previousSize
    setValue('params', next.params)
    setMessage('')
  }
  const resetOptions = () => {
    otherSize.current = undefined
    setExact(false)
    setValue('params', {})
    setMessage('')
  }
  const add = (ids: string[], source?: VersionSource) => {
    const attached = getValues('image_ids')
    const next = Array.from(new Set([...attached, ...ids]))
    if (next.length > max) return setMessage('limit')
    if (source)
      setBinding((old) => ({
        ...old,
        references: { ...old.references, [source.file_id]: source.version_id },
      }))
    setValue('image_ids', next)
    setMessage('')
    focus()
  }
  const inputLimits = layers
    ? spec?.layer_limits?.reference
    : spec?.reference_limits
  const referenceHelp = inputLimits
    ? t('studio.images.referenceLimits', {
        formats: inputLimits.mime_types
          .map((type) => type.split('/')[1].toUpperCase())
          .join(' / '),
        mb: inputLimits.max_bytes / 1048576,
        min: inputLimits.min_pixels,
        max: inputLimits.max_pixels,
        edge: inputLimits.min_edge,
        ratio: inputLimits.max_ratio,
      })
    : ''
  const invalidInput =
    !!inputLimits &&
    !!refs.length &&
    batches.some((batch) =>
      batch.images.some(
        (image) =>
          refs.includes(image.id) && !fitsReference(image, inputLimits),
      ),
    )
  const uploads = useReferenceUploads({
    limits: inputLimits,
    room: max - refs.length,
    append: add,
    warn: setMessage,
  })
  const disabled =
    submit.isPending || uploads.slots.length > 0 || loadingEditor || !!editor
  const reorder = (ids: string[]) => {
    if (mask && ids[0] !== refs[0])
      return setReplace({
        draft: replaceReferences(current(), ids),
        binding: updatedBinding(binding, ids),
        exact,
        recipient,
        dropped,
      })
    setBinding(updatedBinding(binding, ids))
    setValue('image_ids', ids)
    setMessage('')
  }
  const confirmReorder = () => {
    if (replace) prepare(replace, true)
    setReplace(undefined)
  }
  const select = async (
    fileId: string,
    newBase: boolean,
    source?: VersionSource,
  ) => {
    if (disabled || !limits.masked) return
    setLoadingEditor(true)
    setMessage('')
    try {
      const { SelectionEditor } =
        await import('@/components/image-editor/selection-editor')
      setEditor({ Editor: SelectionEditor, fileId, newBase, source })
    } catch {
      setMessage('editorError')
    } finally {
      setLoadingEditor(false)
    }
  }
  const confirmMask = async (file: File) => {
    if (!editor) return
    const { id } = await maskUpload.mutateAsync(file)
    if (!/^[0-9a-f]{32}$/.test(id)) throw new Error()
    if (editor.newBase) start(editor.fileId, id, editor.source)
    else {
      setValue('mask_file_id', id)
      focus()
    }
  }
  const issue = inventory.isError
    ? t('studio.images.modelsError')
    : !inventory.isPending && !models.length
      ? t('flow.noImageModels')
      : !model && models.length
        ? t('studio.images.missing')
        : !spec
          ? ''
          : mask && !spec.mask_encoding
            ? t('studio.images.unsupported')
            : layers && refs.length !== 1
              ? t('studio.images.layerHint')
              : invalidInput
                ? referenceHelp
                : refs.length > max
                  ? t('studio.images.limit', { max })
                  : ''
  const cannotSubmit =
    disabled || !model || !!issue || gallery.isPending || studio.probing
  const send = async (draft: Draft) => {
    if (cannotSubmit || lock.current) return
    lock.current = true
    setMessage('')
    try {
      await submit.mutateAsync(keys.request(draft))
      keys.confirm(draft)
      studio.setLibrary(false)
      setSearch(undefined)
      setRecipient(undefined)
      setMessage('received')
      if (scroll.current) scroll.current.scrollTop = 0
    } catch (error) {
      setMessage(submitError(error))
    } finally {
      lock.current = false
      setConfirmSplit(undefined)
    }
  }
  const request = () => {
    if (!model || !spec || cannotSubmit || lock.current || confirmSplit) return
    const values = current()
    const params = selectedParameters(values.params, parameters)
    const draft: Draft = {
      ...values,
      params,
      model_id: model.id,
      prompt: values.prompt.trim(),
    }
    if (studio.caps?.write)
      draft.artwork_context = versionContext(binding, draft)
    if (params.background === 'transparent' && params.output_format === 'jpeg')
      return setMessage('transparency')
    if (
      params.background === 'transparent' &&
      spec.transparent_requires_reference &&
      (refs.length !== 1 || params.output_format !== 'png')
    )
      return setMessage('transparentReference')
    if (exceedsWanPrompt(model.provider_name, draft.prompt)) {
      setMessage('wanPrompt')
      focus()
      return
    }
    if (!draft.prompt && !layers) return focus()
    const warning =
      modelSizeIssue(spec, params) ??
      sizeIssue(model.provider_name, params, refs.length > 0, exact) ??
      (invalidParameter(params, parameters)
        ? 'invalid_parameters'
        : repeatWarning(draft, batches))
    if (warning) return setMessage(warning)
    if (layers) setConfirmSplit(draft)
    else void send(draft)
  }
  const splitOptions = confirmSplit?.params.layer_decomposition_options as
    { max_images?: number } | undefined
  const splitMax =
    splitOptions?.max_images ?? spec?.layer_limits?.default_max_outputs
  const removeBatch = (batch: ImageBatch) => {
    const removed = new Set(batch.images.map((image) => image.id))
    if (getValues('image_ids').some((id) => removed.has(id))) {
      const next = replaceReferences(
        current(),
        getValues('image_ids').filter((id) => !removed.has(id)),
      )
      reset(next)
      setBinding(updatedBinding(binding, next.image_ids))
      setMessage('removedRef')
    }
    if (previous?.draft.image_ids.some((id) => removed.has(id)))
      setPrevious(undefined)
  }
  return {
    studio,
    binding,
    branch,
    newRoot,
    detach: () => setBinding((old) => ({ references: old.references })),
    referencesOnly: !!(
      refs[0] &&
      !layers &&
      !mask &&
      !binding.parent &&
      binding.references?.[refs[0]]
    ),
    form,
    model,
    inventory,
    models,
    gallery,
    batches,
    scrollRef: scroll,
    recipient: refs.length ? recipient : undefined,
    search,
    setSearch,
    newDrawing,
    mask,
    refs,
    limits,
    max,
    layers,
    parameters,
    exact,
    setExact,
    toggleLayers,
    resetOptions,
    change,
    add,
    uploads,
    disabled,
    issue,
    cannotSubmit,
    inputLimits,
    referenceHelp,
    request,
    pending: submit.isPending,
    previous,
    restore,
    dropped,
    message,
    setMessage,
    start,
    reuse,
    select,
    editor,
    setEditor,
    loadingEditor,
    confirmMask,
    reorder,
    replace,
    setReplace,
    confirmReorder,
    confirmSplit,
    setConfirmSplit,
    splitMax,
    send,
    removeBatch,
  }
}
export type Drawing = ReturnType<typeof useDrawing>

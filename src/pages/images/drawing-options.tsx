import { useTranslation } from 'react-i18next'
import { useFormContext, useWatch } from 'react-hook-form'
import { Link } from 'react-router-dom'
import {
  ArrowUpRight,
  ChevronDown,
  Frame,
  Layers,
  Ratio,
  SlidersHorizontal,
} from 'lucide-react'
import type { ImageGenerationSpec } from '@/api/llm-provider-types'
import { lazyPanel } from '@/components/ui/lazy-panel'
import { ProviderLogo } from '@/components/patterns/provider-logo'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { SelectWithSearch } from '@/components/ui/select-with-search'
import { Switch } from '@/components/ui/switch'
import { ROUTES } from '@/constants'
import type { useTenantModels } from '@/hooks/use-model-provider-request'
import { cn } from '@/lib/utils'
import type { Draft, ImageModel } from '@/pages/images/draft'

const ParameterField = lazyPanel(async () => ({
  default: (await import('@/components/image-editor/parameter-field'))
    .ParameterField,
}))

export function ModelPicker({
  inventory,
  models,
  model,
  disabled,
  change,
}: {
  inventory: ReturnType<typeof useTenantModels>
  models: ImageModel[]
  model?: ImageModel
  disabled: boolean
  change: (next: ImageModel) => void
}) {
  const { t } = useTranslation()
  if (inventory.isPending)
    return (
      <output className="text-xs text-fg-muted">{t('common.loading')}</output>
    )
  if (inventory.isError)
    return (
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => void inventory.refetch()}
      >
        {t('common.retry')}
      </Button>
    )
  if (!models.length)
    return (
      <Button type="button" size="sm" variant="link" asChild>
        <Link to={ROUTES.SETTINGS_MODEL_PROVIDERS}>
          {t('studio.images.configure')}
          <ArrowUpRight />
        </Link>
      </Button>
    )
  return (
    <SelectWithSearch
      id="drawing-model"
      ariaLabel={t('flow.imageGenerationModel')}
      value={model?.id ?? ''}
      disabled={disabled}
      side="top"
      variant="minimal"
      className="gap-space-xs rounded-radius-lg px-space-xs hover:bg-fill-hover"
      placeholder={t('flow.selectModel')}
      options={models.map((item) => ({
        value: item.id,
        label: item.name,
        description: item.provider_name + ' · ' + item.instance_name,
        icon: (
          <ProviderLogo provider={item.provider_name} size="xs" tile={false} />
        ),
      }))}
      onChange={(id) => {
        const selected = models.find((item) => item.id === id)
        if (selected && selected.id !== model?.id) change(selected)
      }}
    />
  )
}

const dimensions = [
  'size',
  'resolution',
  'aspect_ratio',
  'image_size',
  'width',
  'height',
]
const hidden = new Set([...dimensions, 'layer_decomposition'])

type Props = {
  model: ImageModel
  parameters: ImageGenerationSpec['parameters']
  exact: boolean
  setExact: (value: boolean) => void
  toggleLayers: (value: boolean) => void
  resetOptions: () => void
  referenceHelp: string
  editing: boolean
  layers: boolean
  disabled: boolean
}

export function DrawingOptions({
  model,
  parameters,
  exact,
  setExact,
  toggleLayers,
  resetOptions,
  editing,
  referenceHelp,
  layers,
  disabled,
}: Props) {
  const { t } = useTranslation()
  const spec = model.image_generation
  const { control, setValue } = useFormContext<Draft>()
  const params = useWatch({ control, name: 'params' })
  const numeric = !!(
    spec.parameters.width &&
    spec.parameters.height &&
    spec.parameters.resolution
  )
  const fields = Object.keys(parameters)
  const sizes = dimensions.filter((key) => parameters[key])
  const advanced = fields.filter((key) => !hidden.has(key))
  const main = advanced.filter((name) =>
    ['quality', 'n', 'layer_decomposition_options', 'mode'].includes(name),
  )
  const extra = advanced.filter((name) => !main.includes(name))
  const expand = !main.length && !parameters.layer_decomposition
  const scale =
    exact && numeric
      ? [params.width, params.height].map((n) => n || '…').join('×')
      : [params.size, params.aspect_ratio, params.image_size, params.resolution]
          .filter(Boolean)
          .join(' · ')
  const render = (name: string) => (
    <ParameterField
      key={name}
      name={name}
      provider={model.provider_name}
      parameter={parameters[name]}
      path={'params.' + name}
    />
  )
  const input = parameters.size
  const presets = (input?.examples ?? []).filter((item) =>
    /^[0-9]+[x*][0-9]+$/.test(item),
  )
  const count = typeof params.n === 'number' && !layers ? params.n : null
  const optionsText = layers
    ? t('studio.images.layers')
    : [
        typeof params.quality === 'string' && params.quality,
        count && t('studio.images.quantity', { count }),
      ]
        .filter(Boolean)
        .join(' · ') || t('studio.images.options')
  return (
    <>
      {sizes.length > 0 && (
        <Popover>
          <PopoverTrigger asChild>
            <Button
              variant="ghost"
              type="button"
              size="sm"
              disabled={disabled}
              className="drawing-size-trigger max-w-44 rounded-radius-lg"
              aria-label={
                t('studio.images.dimensions') + (scale ? ' · ' + scale : '')
              }
              title={scale || t('studio.images.dimensions')}
            >
              <Ratio />
              <span className="truncate">
                {scale || t('studio.images.dimensions')}
              </span>
            </Button>
          </PopoverTrigger>
          <PopoverContent
            side="top"
            sideOffset={12}
            className="w-80 space-y-space-md"
            aria-label={t('studio.images.dimensions')}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">
                {t('studio.images.dimensions')}
              </h3>
              {numeric && (
                <Label
                  className="flex items-center gap-space-xs"
                  htmlFor="drawing-exact"
                >
                  {t('studio.images.exact')}
                  <Switch
                    id="drawing-exact"
                    size="sm"
                    checked={exact}
                    onCheckedChange={setExact}
                  />
                </Label>
              )}
            </div>
            {presets.length > 0 && !input?.enum && (
              <div className="grid grid-cols-3 gap-space-xs">
                {presets.map((size) => {
                  const [w, h] = size.split(/[x*]/).map(Number)
                  return (
                    <Button
                      key={size}
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-pressed={params.size === size}
                      className={cn(
                        'h-16 flex-col gap-space-xs px-0 text-xs font-normal tabular-nums',
                        params.size === size &&
                          'border-accent-line bg-accent-soft text-accent-fg',
                      )}
                      onClick={() => setValue('params.size', size)}
                    >
                      <span className="flex h-6 items-center">
                        <span
                          className="rounded-radius-sm border-2 border-current"
                          style={{
                            width: (w / Math.max(w, h)) * 23,
                            height: (h / Math.max(w, h)) * 23,
                          }}
                        />
                      </span>
                      {size}
                    </Button>
                  )
                })}
              </div>
            )}
            <div
              className={cn(
                'grid gap-space-sm [&>*]:min-w-0',
                sizes.length > 1 && 'grid-cols-2',
              )}
            >
              {sizes.map(render)}
            </div>
            {model.provider_name === 'Tongyi-Qianwen' && (
              <p className="text-xs text-fg-muted">
                {t(editing ? 'studio.images.wanEdit' : 'studio.images.wanSize')}
              </p>
            )}
            {!layers && spec.size_limits && (
              <p className="text-xs leading-relaxed text-fg-muted">
                {t('studio.images.sizeHelp', {
                  min: spec.size_limits.min_pixels,
                  max: spec.size_limits.max_pixels,
                  ratio: spec.size_limits.max_ratio,
                  presets: spec.size_limits.presets.join(' / '),
                })}
                {spec.size_limits.max_edge &&
                  t('studio.images.edgeHelp', {
                    max: spec.size_limits.max_edge,
                    step: spec.size_limits.step,
                  })}
              </p>
            )}
            {!layers && input?.examples && (
              <div className="flex flex-wrap gap-space-xs">
                {input.examples
                  .filter(
                    (option) =>
                      !presets.includes(option) &&
                      !(
                        editing &&
                        model.provider_name === 'Tongyi-Qianwen' &&
                        option === '4K'
                      ),
                  )
                  .map((option) => (
                    <Button
                      size="sm"
                      variant="secondary"
                      type="button"
                      key={option}
                      onClick={() => setValue('params.size', option)}
                    >
                      {option}
                    </Button>
                  ))}
              </div>
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setExact(false)
                for (const name of dimensions)
                  if (spec.parameters[name])
                    setValue(('params.' + name) as `params.${string}`, '')
              }}
            >
              <Frame />
              {t('studio.images.modelDefault')}
            </Button>
          </PopoverContent>
        </Popover>
      )}
      {(advanced.length > 0 || parameters.layer_decomposition) && (
        <Popover>
          <PopoverTrigger asChild>
            <Button
              type="button"
              size="sm"
              variant={layers ? 'secondary' : 'ghost'}
              className="drawing-options-trigger max-w-40 rounded-radius-lg"
              disabled={disabled}
              aria-label={
                t('studio.images.options') +
                (optionsText === t('studio.images.options')
                  ? ''
                  : ' · ' + optionsText)
              }
              title={t('studio.images.options')}
            >
              {layers ? <Layers /> : <SlidersHorizontal />}
              <span className="truncate">{optionsText}</span>
              {count && count > 1 ? (
                <span className="drawing-count" aria-hidden>
                  ×{count}
                </span>
              ) : null}
            </Button>
          </PopoverTrigger>
          <PopoverContent
            align="end"
            side="top"
            sideOffset={12}
            className="w-80 space-y-space-md"
            aria-label={t('studio.images.options')}
          >
            <div className="flex items-center justify-between gap-space-sm">
              <h3 className="text-sm font-semibold">
                {t('studio.images.options')}
              </h3>
              <Button
                variant="ghost"
                type="button"
                size="sm"
                onClick={resetOptions}
              >
                {t('studio.images.resetOptions')}
              </Button>
            </div>
            {parameters.layer_decomposition && (
              <div className="space-y-space-xs rounded-radius-lg bg-fill-muted p-space-sm">
                <Label
                  className="flex items-center gap-space-xs"
                  htmlFor="drawing-layers"
                >
                  <Layers className="size-icon-sm" />
                  {t('studio.images.layers')}
                  <Switch
                    id="drawing-layers"
                    size="sm"
                    className="ml-auto"
                    checked={layers}
                    onCheckedChange={toggleLayers}
                  />
                </Label>
                <p className="text-xs text-fg-muted">
                  {t('studio.images.layerHint')}
                </p>
                {layers && referenceHelp && (
                  <p className="text-xs text-fg-muted">{referenceHelp}</p>
                )}
              </div>
            )}
            <div className="space-y-space-sm">
              {(expand ? advanced : main).map((name) => (
                <div key={name} className="space-y-space-xs">
                  {render(name)}
                  {name === 'quality' && parameters.quality.examples && (
                    <div className="flex flex-wrap gap-space-xs">
                      {parameters.quality.examples.map((quality) => (
                        <Button
                          type="button"
                          key={quality}
                          size="sm"
                          variant={
                            params.quality === quality ? 'secondary' : 'ghost'
                          }
                          aria-pressed={params.quality === quality}
                          onClick={() => setValue('params.quality', quality)}
                        >
                          {quality}
                        </Button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
            {spec.transparent_requires_reference && !layers && (
              <p className="text-xs text-fg-muted">
                {t('studio.images.transparentReference')}
              </p>
            )}
            {!expand && extra.length > 0 && (
              <details className="group border-t border-line-subtle">
                <summary className="flex cursor-pointer list-none items-center justify-between pt-space-sm text-sm font-medium">
                  {t('studio.images.advanced')}
                  <ChevronDown className="size-icon-sm group-open:rotate-180" />
                </summary>
                <div className="space-y-space-sm pt-space-sm">
                  {extra.map(render)}
                </div>
              </details>
            )}
          </PopoverContent>
        </Popover>
      )}
    </>
  )
}

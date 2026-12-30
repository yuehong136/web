import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { ProviderDraft } from './provider-form-schema'
import {
  formats,
  SOMARK_REGIONS,
  switches,
  type SoMarkOptions,
} from './somark-config'

interface RegionProps {
  draft: ProviderDraft
  change: <K extends keyof ProviderDraft>(
    name: K,
    value: ProviderDraft[K],
  ) => void
}

const formatNames = Object.keys(formats) as (keyof typeof formats)[]
const switchNames = Object.keys(switches) as (keyof typeof switches)[]

export function SoMarkRegion({ draft, change }: RegionProps) {
  const { t } = useTranslation()
  const selected = SOMARK_REGIONS.find(
    ({ endpoint }) => endpoint === draft.baseUrl.trim().replace(/\/+$/, ''),
  )
  return (
    <div className="flex flex-wrap items-center gap-space-xs">
      {SOMARK_REGIONS.map(({ name, endpoint }) => (
        <Button
          key={name}
          type="button"
          size="sm"
          variant={selected?.name === name ? 'secondary' : 'outline'}
          aria-pressed={selected?.name === name}
          onClick={() => {
            if (selected?.name === name) return
            change('apiKey', '')
            change('baseUrl', endpoint)
          }}
        >
          {t('settings.models.somark.' + name)}
        </Button>
      ))}
      {selected && (
        <a
          href={selected.purchase}
          target="_blank"
          rel="noopener noreferrer"
          className="px-space-xs text-xs text-accent-fg underline focus-ring"
        >
          {t('settings.models.somark.purchase')}
        </a>
      )}
      {selected?.name === 'mainland' && (
        <a
          href="https://somark.cn/workbench/apikey"
          target="_blank"
          rel="noopener noreferrer"
          className="px-space-xs text-xs text-accent-fg underline focus-ring"
        >
          {t('settings.models.somark.keys')}
        </a>
      )}
    </div>
  )
}

export function SoMarkModelOptions({
  options,
  onChange,
  expanded = false,
}: {
  options: SoMarkOptions
  onChange: (next: SoMarkOptions) => void
  expanded?: boolean
}) {
  const { t } = useTranslation()
  const id = useId()
  return (
    <details
      open={expanded}
      className="rounded-radius-lg border border-line-subtle px-space-base py-space-sm"
    >
      <summary className="cursor-pointer text-sm font-medium text-fg focus-ring">
        {t('settings.models.somark.advanced')}
      </summary>
      <p className="mt-space-xs text-xs text-fg-muted">
        {t('settings.models.somark.scope')}
      </p>
      <div className="mt-space-base grid grid-cols-2 gap-space-base">
        {formatNames.map((name) => (
          <div className="min-w-0 space-y-space-sm" key={name}>
            <Label htmlFor={id + name}>
              {t('settings.models.somark.' + name)}
            </Label>
            <Select
              value={options[name]}
              onValueChange={(value) => onChange({ ...options, [name]: value })}
            >
              <SelectTrigger id={id + name} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {formats[name].map((value) => (
                  <SelectItem key={value} value={value}>
                    {value === 'none'
                      ? t('settings.models.somark.noImages')
                      : value}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ))}
        <div className="min-w-0 space-y-space-sm">
          <Label htmlFor={id + 'cs'}>
            {t('settings.models.somark.somark_cs_format')}
          </Label>
          <output
            id={id + 'cs'}
            className="block py-space-sm text-sm text-fg-muted"
          >
            {t('reference.docType.image')}
          </output>
        </div>
      </div>
      <div className="mt-space-base divide-y divide-line-subtle">
        {switchNames.map((name) => (
          <div
            key={name}
            className="flex items-center justify-between gap-space-sm py-space-sm"
          >
            <Label htmlFor={id + name}>
              {t('settings.models.somark.' + name)}
            </Label>
            <Switch
              id={id + name}
              checked={options[name]}
              onCheckedChange={(value) =>
                onChange({ ...options, [name]: value })
              }
            />
          </div>
        ))}
      </div>
    </details>
  )
}

import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Input } from '@/components/ui/input'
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
import { formats, switches } from './somark-config'

interface SoMarkFieldsProps {
  draft: ProviderDraft
  change: <K extends keyof ProviderDraft>(
    name: K,
    value: ProviderDraft[K],
  ) => void
}

const formatNames = Object.keys(formats) as (keyof typeof formats)[]
const switchNames = Object.keys(switches) as (keyof typeof switches)[]

export function SoMarkFields({ draft, change }: SoMarkFieldsProps) {
  const { t } = useTranslation()
  const id = useId()
  const options = draft.somark
  return (
    <>
      {(['modelName', 'baseUrl', 'apiKey'] as const).map((name) => (
        <div className="space-y-space-sm" key={name}>
          <Label htmlFor={id + name}>{t('settings.models.form.' + name)}</Label>
          <Input
            id={id + name}
            type={
              name === 'apiKey'
                ? 'password'
                : name === 'baseUrl'
                  ? 'url'
                  : 'text'
            }
            autoComplete="off"
            value={draft[name]}
            required={name !== 'apiKey'}
            aria-describedby={name === 'apiKey' ? id + 'hint' : undefined}
            onChange={(event) => change(name, event.target.value)}
          />
          {name === 'apiKey' && (
            <p id={id + 'hint'} className="text-xs text-fg-muted">
              {t('settings.models.somark.keyHint')}
            </p>
          )}
        </div>
      ))}
      <details className="rounded-radius-lg border border-line-subtle px-space-base py-space-sm">
        <summary className="cursor-pointer text-sm font-medium text-fg">
          {t('settings.models.somark.advanced')}
        </summary>
        <div className="mt-space-base grid grid-cols-1 gap-space-base sm:grid-cols-3">
          {formatNames.map((name) => (
            <div className="min-w-0 space-y-space-sm" key={name}>
              <Label htmlFor={id + name}>
                {t('settings.models.somark.' + name)}
              </Label>
              <Select
                value={options[name]}
                onValueChange={(value) =>
                  change('somark', { ...options, [name]: value })
                }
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
                  change('somark', { ...options, [name]: value })
                }
              />
            </div>
          ))}
        </div>
      </details>
    </>
  )
}

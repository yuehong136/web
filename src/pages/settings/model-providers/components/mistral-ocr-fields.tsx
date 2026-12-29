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
import { MISTRAL_OCR_MODEL } from './mistral-ocr-config'

export function MistralOcrFields({
  draft,
  change,
}: {
  draft: ProviderDraft
  change: <K extends keyof ProviderDraft>(
    name: K,
    value: ProviderDraft[K],
  ) => void
}) {
  const { t } = useTranslation()
  const id = useId()
  return (
    <>
      <div className="space-y-space-sm">
        <Label htmlFor={id + 'key'}>{t('settings.models.form.apiKey')}</Label>
        <Input
          id={id + 'key'}
          type="password"
          autoComplete="new-password"
          spellCheck={false}
          required
          value={draft.apiKey}
          onChange={(event) => change('apiKey', event.target.value)}
        />
      </div>
      <div className="space-y-space-sm">
        <Label htmlFor={id + 'endpoint'}>
          {t('settings.models.form.baseUrl')}
        </Label>
        <Input
          id={id + 'endpoint'}
          type="url"
          autoComplete="new-password"
          spellCheck={false}
          required
          value={draft.baseUrl}
          onChange={(event) => change('baseUrl', event.target.value)}
        />
      </div>
      <section
        aria-labelledby={id + 'model'}
        className="space-y-space-base border-t border-line-subtle pt-space-base"
      >
        <h3 id={id + 'model'} className="font-mono text-sm font-medium text-fg">
          {MISTRAL_OCR_MODEL}
        </h3>
        <div className="flex flex-wrap items-center justify-between gap-space-sm">
          <Label htmlFor={id + 'format'}>
            {t('settings.models.mistralOcr.tables')}
          </Label>
          <Select
            value={draft.mistralFormat}
            onValueChange={(value) =>
              change('mistralFormat', value === 'html' ? 'html' : 'markdown')
            }
          >
            <SelectTrigger id={id + 'format'} className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="html">
                {t('settings.models.mistralOcr.html')}
              </SelectItem>
              <SelectItem value="markdown">
                {t('settings.models.mistralOcr.markdown')}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center justify-between gap-space-sm">
          <Label htmlFor={id + 'keep'}>
            {t('settings.models.mistralOcr.headers')}
          </Label>
          <Switch
            id={id + 'keep'}
            checked={draft.mistralKeepHeaders}
            onCheckedChange={(value) => change('mistralKeepHeaders', value)}
          />
        </div>
      </section>
    </>
  )
}

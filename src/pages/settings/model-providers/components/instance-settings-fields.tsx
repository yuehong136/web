import { useTranslation } from 'react-i18next'
import type { ModelInstance } from '@/api/llm-provider-types'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import type { SettingsChange, SettingsEdit } from './instance-settings'

export function InstanceSettingsFields({
  instance,
  edit,
  onChange,
  error,
}: {
  instance: ModelInstance
  edit: SettingsEdit
  onChange: (next: SettingsEdit) => void
  error?: SettingsChange['error']
}) {
  const { t } = useTranslation()
  return (
    <>
      {edit.fields.map(({ name, label, kind, values }) => {
        if (
          name === 'mineru_server_url' &&
          edit.values.mineru_backend !== 'vlm-http-client'
        )
          return null
        const id = `setting-${instance.id}-${name}`
        const set = (value: string) =>
          onChange({ ...edit, values: { ...edit.values, [name]: value } })
        const title =
          instance.provider_name === 'PaddleOCR'
            ? t(
                `settings.models.paddleOCR.${name === 'paddleocr_api_url' ? 'apiUrl' : label}`,
              )
            : t(`settings.models.form.${label}`)
        const hint =
          name === 'fish_audio_refid'
            ? t('settings.models.form.fishReferenceHint')
            : undefined
        const value = edit.values[name]
        const saved =
          instance.has_api_key &&
          (!['OpenDataLoader', 'PaddleOCR'].includes(instance.provider_name) ||
            instance.provider_settings?.has_token)
        return (
          <div key={name} className="flex min-w-0 flex-col gap-space-xs">
            <Label htmlFor={id}>{title}</Label>
            {kind === 'select' ? (
              <Select value={value} onValueChange={set}>
                <SelectTrigger id={id}>
                  <SelectValue placeholder={title} />
                </SelectTrigger>
                <SelectContent>
                  {values?.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : kind === 'toggle' ? (
              <Switch
                id={id}
                checked={value === '1'}
                onCheckedChange={(checked) => set(checked ? '1' : '0')}
              />
            ) : (
              <Input
                id={id}
                type={
                  kind === 'secret'
                    ? 'password'
                    : kind === 'number' || kind === 'url'
                      ? kind
                      : 'text'
                }
                autoComplete={
                  kind === 'secret' || kind === 'url' || name === 'group_id'
                    ? 'new-password'
                    : 'off'
                }
                value={value}
                onChange={(event) => set(event.target.value)}
                aria-describedby={hint ? `${id}-hint` : undefined}
                placeholder={
                  kind === 'secret' && saved
                    ? t('settings.models.form.savedCredential')
                    : undefined
                }
              />
            )}
            {hint && (
              <p id={`${id}-hint`} className="text-xs text-fg-muted">
                {hint}
              </p>
            )}
          </div>
        )
      })}
      {error && (
        <p role="alert" className="text-sm text-danger-fg sm:col-span-2">
          {t(`settings.models.form.${error}`)}
        </p>
      )}
    </>
  )
}

export function VoiceIdField({
  id,
  value,
  disabled,
  onChange,
}: {
  id: string
  value: string
  disabled: boolean
  onChange: (value: string) => void
}) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col gap-space-xs sm:col-span-2">
      <Label htmlFor={`voice-${id}`}>
        {t('settings.models.form.mistralVoiceId')}
      </Label>
      <Input
        id={`voice-${id}`}
        value={value}
        disabled={disabled}
        aria-describedby={`voice-hint-${id}`}
        autoComplete="off"
        onChange={(event) => onChange(event.target.value)}
      />
      <p id={`voice-hint-${id}`} className="text-xs text-fg-muted">
        {t('settings.models.form.mistralVoiceHint')}
      </p>
    </div>
  )
}

export function CredentialField({
  instance,
  credential,
  setKey,
  setVoiceId,
  needsKey,
  clear,
  setClear,
}: {
  instance: ModelInstance
  credential: string
  setKey: (value: string) => void
  setVoiceId: (value: string) => void
  needsKey: boolean
  clear: boolean
  setClear: (value: boolean) => void
}) {
  const { t } = useTranslation()
  const google = instance.provider_name === 'Google Cloud'
  const stepFun = instance.provider_name === 'StepFun'
  const kling = instance.provider_name === 'Kling'
  return (
    <div className="flex flex-col gap-space-xs sm:col-span-2">
      {google && instance.provider_settings?.has_project && (
        <span className="text-xs text-fg-muted">
          {t('settings.models.form.privateProject')}
        </span>
      )}
      <Label htmlFor={`key-${instance.id}`}>
        {t(
          google
            ? 'settings.models.form.serviceAccountKey'
            : 'settings.models.instances.credential',
        )}
      </Label>
      <Input
        id={`key-${instance.id}`}
        type="password"
        aria-describedby={
          google || (stepFun && needsKey)
            ? `key-hint-${instance.id}`
            : undefined
        }
        aria-required={(stepFun && needsKey) || undefined}
        disabled={clear}
        autoComplete="new-password"
        value={credential}
        onChange={(event) => {
          const next = event.target.value
          setKey(next)
          if (!next.trim() || next.trimStart().startsWith('{')) setVoiceId('')
        }}
        placeholder={
          stepFun && needsKey
            ? undefined
            : t('settings.models.localModel.editKeyHint')
        }
      />
      {(google || (stepFun && needsKey)) && (
        <output
          id={`key-hint-${instance.id}`}
          className="text-xs text-fg-muted"
        >
          {t(
            google
              ? 'settings.models.form.vertexKeyHint'
              : 'settings.models.regions.newKey',
          )}
        </output>
      )}
      {!google && !kling && (
        <Label
          htmlFor={`clear-${instance.id}`}
          className="flex items-center gap-space-sm text-sm text-fg-muted"
        >
          <Checkbox
            id={`clear-${instance.id}`}
            disabled={!!credential.trim()}
            checked={clear}
            onCheckedChange={(checked) => setClear(checked === true)}
          />
          {t('settings.models.instances.clearKey')}
        </Label>
      )}
    </div>
  )
}

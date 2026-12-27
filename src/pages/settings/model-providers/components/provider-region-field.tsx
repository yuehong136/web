import { useTranslation } from 'react-i18next'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

export function ProviderRegionField({
  provider,
  id = 'model-instance-region',
  value,
  onChange,
  urls,
}: {
  provider: string
  id?: string
  value: string
  onChange: (value: string) => void
  urls?: Record<string, string>
}) {
  const { t } = useTranslation()
  // Google Cloud has a required location beside its service account.
  if (provider === 'Google Cloud' || provider === 'Kling') return null
  const huawei = provider === 'HuaweiCloud'
  const hunyuan = provider === 'Tencent Hunyuan'
  const domestic = huawei ? 'cn-southwest-2' : hunyuan ? 'default' : 'cn'
  const international = huawei ? 'ap-southeast-1' : 'intl'
  const region = !value || value === 'default' ? domestic : value
  return (
    <>
      <Label htmlFor={id}>{t('settings.models.instances.region')}</Label>
      {provider === 'Tongyi-Qianwen' || huawei || hunyuan ? (
        <>
          <Select value={region} onValueChange={onChange}>
            <SelectTrigger id={id} aria-describedby={`${id}-hint`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={domestic}>
                {t('settings.models.regions.cn')}
                {huawei && ' · ' + domestic}
              </SelectItem>
              {hunyuan && (
                <SelectItem value="default-backup">
                  {t('settings.models.regions.cnBackup')}
                </SelectItem>
              )}
              <SelectItem value={international}>
                {t('settings.models.regions.intl')}
                {huawei && ' · ' + international}
              </SelectItem>
              {hunyuan && (
                <SelectItem value="intl-backup">
                  {t('settings.models.regions.intlBackup')}
                </SelectItem>
              )}
            </SelectContent>
          </Select>
          <p id={`${id}-hint`} className="text-xs break-words text-fg-muted">
            {t('settings.models.regions.endpointHint')}
            {urls?.[region] && (
              <span className="block break-all">{urls[region]}</span>
            )}
          </p>
        </>
      ) : (
        <Input
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </>
  )
}

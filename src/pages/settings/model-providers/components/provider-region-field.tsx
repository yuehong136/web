import { useTranslation } from 'react-i18next'
import { stepFunEndpointError, stepFunEndpoints } from './instance-payload'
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
  baseUrl,
}: {
  provider: string
  id?: string
  value: string
  onChange: (value: string) => void
  urls?: Record<string, string>
  baseUrl?: string
}) {
  const { t } = useTranslation()
  // Google Cloud has a required location beside its service account.
  if (provider === 'Google Cloud' || provider === 'Kling') return null
  const huawei = provider === 'HuaweiCloud'
  const hunyuan = provider === 'Tencent Hunyuan'
  const stepFun = provider === 'StepFun'
  const domestic = stepFun
    ? 'china'
    : huawei
      ? 'cn-southwest-2'
      : hunyuan
        ? 'default'
        : 'cn'
  const international = stepFun ? 'default' : huawei ? 'ap-southeast-1' : 'intl'
  const region = !value || (!stepFun && value === 'default') ? domestic : value
  const plan = stepFun && region === 'plan'
  const endpoint =
    urls?.[region] ?? (stepFun ? stepFunEndpoints[region] : undefined)
  const error =
    stepFun &&
    baseUrl !== undefined &&
    stepFunEndpointError(baseUrl.trim(), region)
  return (
    <>
      <Label htmlFor={id}>
        {t(
          stepFun
            ? 'settings.models.regions.stepTarget'
            : 'settings.models.instances.region',
        )}
      </Label>
      {provider === 'Tongyi-Qianwen' || huawei || hunyuan || stepFun ? (
        <>
          <Select value={region} onValueChange={onChange}>
            <SelectTrigger id={id} aria-describedby={`${id}-hint`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {stepFun &&
                !plan &&
                region !== domestic &&
                region !== international && (
                  <SelectItem value={region}>{region}</SelectItem>
                )}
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
              {stepFun && (
                <SelectItem value="plan">
                  {t('settings.models.regions.stepPlan')}
                </SelectItem>
              )}
              {hunyuan && (
                <SelectItem value="intl-backup">
                  {t('settings.models.regions.intlBackup')}
                </SelectItem>
              )}
            </SelectContent>
          </Select>
          <div
            id={`${id}-hint`}
            className="space-y-space-xs text-xs break-words text-fg-muted"
          >
            <p>
              {t(
                plan
                  ? 'settings.models.regions.stepPlanHint'
                  : 'settings.models.regions.endpointHint',
              )}
            </p>
            {endpoint && (
              <span className="block font-mono break-all">{endpoint}</span>
            )}
            {error && (
              <p role="alert" className="text-danger-fg">
                {t('settings.models.regions.stepConflict')}
              </p>
            )}
          </div>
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

/** A stored StepFun code names a location, not a fallback rule. */
export function ProviderRegionName({
  provider,
  region,
}: {
  provider: string
  region: string
}) {
  const { t } = useTranslation()
  if (provider === 'StepFun') {
    if (region === 'default') return <>{t('settings.models.regions.intl')}</>
    if (region === 'china') return <>{t('settings.models.regions.cn')}</>
    if (region === 'plan') return <>{t('settings.models.regions.stepPlan')}</>
  }
  return <>{region}</>
}

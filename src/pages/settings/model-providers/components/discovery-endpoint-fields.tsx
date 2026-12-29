import { useTranslation } from 'react-i18next'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ProviderRegionField } from './provider-region-field'

type Props = {
  provider: string
  officialAimlapi: boolean
  requiresUrl: boolean
  url: string
  region: string
  onUrlChange: (value: string) => void
  onRegionChange: (value: string) => void
}

export function DiscoveryEndpointFields({
  provider,
  officialAimlapi,
  requiresUrl,
  url,
  region,
  onUrlChange,
  onRegionChange,
}: Props) {
  const { t } = useTranslation()
  const inference = provider === 'HuggingFace'
  const gateway = provider === 'New API'
  const aimlapi = provider === 'aimlapi.com'
  return (
    <>
      <Label htmlFor="discovery-url">
        {t('settings.models.instances.baseUrl')}
        {requiresUrl && (
          <span aria-hidden className="ml-space-xs text-danger-fg">
            *
          </span>
        )}
      </Label>
      <Input
        id="discovery-url"
        autoComplete="new-password"
        className="bg-sunken"
        required={requiresUrl}
        aria-describedby={
          inference
            ? 'inference-url-hint'
            : gateway
              ? 'gateway-url-hint'
              : aimlapi && !officialAimlapi
                ? 'aimlapi-url-hint'
                : undefined
        }
        value={url}
        onChange={(event) => onUrlChange(event.target.value)}
      />
      {aimlapi ? (
        !officialAimlapi && (
          <p id="aimlapi-url-hint" className="text-xs text-fg-muted">
            {t('settings.models.aimlapi.custom')}
          </p>
        )
      ) : inference ? (
        <p id="inference-url-hint" className="text-xs text-fg-muted">
          {t('settings.models.discovery.inferenceHint')}
        </p>
      ) : gateway ? (
        <p id="gateway-url-hint" className="text-xs text-fg-muted">
          {t('settings.models.discovery.gatewayHint')}
        </p>
      ) : provider === 'Tongyi-Qianwen' ? (
        <ProviderRegionField
          provider={provider}
          id="discovery-region"
          value={region}
          onChange={onRegionChange}
        />
      ) : provider === 'Jina' ? null : (
        <>
          <Label htmlFor="discovery-region">
            {t('settings.models.instances.region')}
          </Label>
          <Input
            id="discovery-region"
            value={region}
            onChange={(event) => onRegionChange(event.target.value)}
          />
        </>
      )}
    </>
  )
}

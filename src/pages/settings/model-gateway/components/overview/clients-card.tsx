import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { GatewayCatalog, GatewayOverview } from '@/api/model-gateway'
import { SectionCard } from '@/components/patterns'
import { ProviderLogo } from '@/components/patterns/provider-logo'
import { Button } from '@/components/ui/button'
import {
  CLIENT_LOG_NAMES,
  GATEWAY_CLIENTS,
  clientLogo,
  type GatewayClient,
} from '../../client-setup'
import { LOG_PARAMS, ROUTES_PARAM, type GatewayNavigate } from '../../constants'
import { PREFIX, formatInstant, resolveBaseUrl } from '../../utils'
import { ClientSetupDialog } from '../clients/client-setup-dialog'
import { useClientLastCall } from '../clients/client-seen'
import { rowTime } from '../logs/log-row'
import { StatusDot } from '../status-dot'

const CLIENTS = `${PREFIX}.clients`

function ClientTile({
  client,
  onSetUp,
}: {
  client: GatewayClient
  onSetUp: () => void
}) {
  const { t } = useTranslation()
  const { last } = useClientLastCall(client)
  const name = CLIENT_LOG_NAMES[client]
  return (
    <li className="flex min-w-0 flex-[1_1_16rem] items-center gap-space-md rounded-radius-lg border border-line-subtle p-space-md">
      <ProviderLogo provider={clientLogo(name) ?? ''} size="lg" />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-space-xs">
          <span className="text-sm font-medium text-fg">{name}</span>
          {last?.client_version ? (
            <span className="truncate text-xs text-fg-subtle">
              {last.client_version}
            </span>
          ) : null}
        </div>
        {last ? (
          <StatusDot tone="success" className="text-xs">
            <span title={formatInstant(last.started_at) ?? undefined}>
              {t(`${CLIENTS}.lastCall`, { time: rowTime(last.started_at) })}
            </span>
          </StatusDot>
        ) : (
          <StatusDot tone="neutral" className="text-xs">
            {t(`${CLIENTS}.noCalls`)}
          </StatusDot>
        )}
      </div>
      <Button
        size="sm"
        variant="outline"
        aria-label={t(`${CLIENTS}.setUpClient`, { client: name })}
        onClick={onSetUp}
      >
        {t(`${CLIENTS}.setUp`)}
      </Button>
    </li>
  )
}

interface ClientsCardProps {
  overview: GatewayOverview
  catalog: GatewayCatalog
  onNavigate: GatewayNavigate
}

/**
 * The coding agents the gateway has an address of its own for: whether each
 * has called yet, and the steps to set it up.
 */
export function ClientsCard({
  overview,
  catalog,
  onNavigate,
}: ClientsCardProps) {
  const { t } = useTranslation()
  const [opened, setOpened] = useState<GatewayClient | null>(null)
  return (
    <SectionCard padding="none" aria-labelledby="gateway-clients-title">
      <div className="flex flex-wrap items-center gap-space-lg p-space-lg">
        <div className="min-w-0 flex-[1_1_16rem]">
          <h2
            id="gateway-clients-title"
            className="text-base font-semibold text-fg"
          >
            {t(`${CLIENTS}.title`)}
          </h2>
          <p className="mt-space-2xs text-sm text-fg-muted">
            {t(`${CLIENTS}.hint`)}
          </p>
        </div>
        <ul className="flex min-w-0 flex-[2_1_32rem] flex-wrap gap-space-md">
          {GATEWAY_CLIENTS.map((client) => (
            <ClientTile
              key={client}
              client={client}
              onSetUp={() => setOpened(client)}
            />
          ))}
        </ul>
      </div>
      {opened ? (
        <ClientSetupDialog
          client={opened}
          baseUrl={resolveBaseUrl(overview) ?? ''}
          models={catalog.models}
          apiKey={t(`${PREFIX}.overview.sampleKey`)}
          hasKey={false}
          providerName={t('layout.brandName')}
          onEditRoutes={
            catalog.model_routes
              ? () => onNavigate('models', { [ROUTES_PARAM]: '1' })
              : undefined
          }
          onViewLogs={() =>
            onNavigate('logs', {
              [LOG_PARAMS.client]: CLIENT_LOG_NAMES[opened],
              [LOG_PARAMS.range]: '30',
            })
          }
          onClose={() => setOpened(null)}
        />
      ) : null}
    </SectionCard>
  )
}

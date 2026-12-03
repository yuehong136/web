import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ProviderLogo } from '@/components/patterns/provider-logo'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { SegmentedControl } from '@/components/ui/segmented-control'
import {
  CLIENT_LOG_NAMES,
  GATEWAY_CLIENTS,
  clientLogo,
  type GatewayClient,
} from '../../client-setup'
import { PREFIX } from '../../utils'
import { ClientSetup, type ClientSetupProps } from './client-setup'

interface ClientSetupDialogProps extends Omit<ClientSetupProps, 'client'> {
  /** The client shown first. */
  client: GatewayClient
  onClose: () => void
}

/** The setup steps of the coding agents, one client at a time. */
export function ClientSetupDialog({
  client: first,
  onClose,
  ...setup
}: ClientSetupDialogProps) {
  const { t } = useTranslation()
  const [client, setClient] = useState<GatewayClient>(first)
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>{t(`${PREFIX}.clients.dialogTitle`)}</DialogTitle>
          <DialogDescription>
            {t(`${PREFIX}.clients.dialogDescription`)}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-space-lg">
          <SegmentedControl
            aria-label={t(`${PREFIX}.clients.clientLabel`)}
            value={client}
            onValueChange={setClient}
            options={GATEWAY_CLIENTS.map((value) => ({
              value,
              label: CLIENT_LOG_NAMES[value],
              icon: (
                <ProviderLogo
                  provider={clientLogo(CLIENT_LOG_NAMES[value]) ?? ''}
                  size="xs"
                  tile={false}
                />
              ),
            }))}
          />
          {/* Each client keeps its own model choice: a fresh one per client. */}
          <ClientSetup key={client} client={client} {...setup} />
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}

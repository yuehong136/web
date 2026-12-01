import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { KeyRound } from 'lucide-react'
import { ProviderLogo } from '@/components/patterns/provider-logo'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useFetchFactories } from '@/hooks/use-llm-request'
import { AvailableModels } from './available-models'
import { detectKeyProvider } from './provider-key-detect'

/**
 * Where a provider gets connected: paste a key and let its prefix name the
 * provider, or search the catalog by name and capability. The pasted key
 * stays in this dialog's memory until it is handed to the connect form.
 */
export function ProviderCatalogDialog({
  open,
  onClose,
  onConnect,
}: {
  open: boolean
  onClose: () => void
  /** Opens the connect form, with the pasted key when one was recognised. */
  onConnect: (provider: string, key?: string) => void
}) {
  const { t } = useTranslation()
  const { factories } = useFetchFactories()
  const [key, setKey] = useState('')
  const names = useMemo(
    () => [...new Set(factories.map((factory) => factory.name))],
    [factories],
  )
  const detected = detectKeyProvider(key, names)
  const close = () => {
    setKey('')
    onClose()
  }
  const connect = (provider: string, pasted?: string) => {
    setKey('')
    onConnect(provider, pasted)
  }
  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent size="xl">
        <DialogHeader>
          <DialogTitle>{t('settings.models.connectProvider')}</DialogTitle>
          <DialogDescription>
            {t('settings.models.catalog.description')}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-space-md">
          <form
            className="flex flex-col gap-space-sm"
            onSubmit={(event) => {
              event.preventDefault()
              if (detected) connect(detected, key.trim())
            }}
          >
            <Input
              type="password"
              autoComplete="off"
              aria-label={t('settings.models.catalog.pasteKey')}
              placeholder={t('settings.models.catalog.pasteKey')}
              value={key}
              onChange={(event) => setKey(event.target.value)}
              leftIcon={<KeyRound aria-hidden className="size-icon-sm" />}
            />
            {detected ? (
              <output className="flex flex-wrap items-center gap-space-sm rounded-radius-lg border border-accent-line bg-accent-soft px-space-md py-space-sm">
                <ProviderLogo provider={detected} size="md" />
                <div className="flex min-w-0 flex-1 basis-48 flex-col">
                  <p className="text-sm font-medium text-fg">
                    {t('settings.models.catalog.detected', { name: detected })}
                  </p>
                  <p className="text-xs text-fg-muted">
                    {t('settings.models.catalog.detectedHint')}
                  </p>
                </div>
                <Button type="submit" size="sm">
                  {t('settings.models.connectNamed', { name: detected })}
                </Button>
              </output>
            ) : key.trim() ? (
              <output className="text-xs text-fg-muted">
                {t('settings.models.catalog.notDetected')}
              </output>
            ) : null}
          </form>
          <AvailableModels
            layout="grid"
            handleAddModel={(provider) => connect(provider)}
          />
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}

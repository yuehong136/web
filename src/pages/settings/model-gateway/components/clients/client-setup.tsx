import { useState, type ReactNode } from 'react'
import { ExternalLink } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { GatewayCatalogModel } from '@/api/model-gateway'
import { Button } from '@/components/ui/button'
import {
  CODEX_KEY_VARIABLE,
  ccSwitchLink,
  claudeCodeModelName,
  claudeCodePowershell,
  claudeCodeSettings,
  claudeCodeShell,
  clientModels,
  codexConfig,
  codexPowershell,
  codexShell,
  gatewayRoot,
  type GatewayClient,
} from '../../client-setup'
import { PREFIX } from '../../utils'
import { CodeSamples } from '../code-samples'
import { ModelChoice } from '../model-choice'
import { ClientSeen } from './client-seen'

const CLIENTS = `${PREFIX}.clients`
const CC_SWITCH_SITE = 'https://ccswitch.io'

export interface ClientSetupProps {
  client: GatewayClient
  /** The data plane address as the overview gives it, with its `/v1`. */
  baseUrl: string
  /** The models the key can call; the client's own choice is made from these. */
  models: GatewayCatalogModel[]
  /** A key just created, or the placeholder shown where none is at hand. */
  apiKey: string
  /** `apiKey` is a real key: the snippets work as they are and can be sent to CC Switch. */
  hasKey: boolean
  /** Counts only this key's calls as the client getting through. */
  keyId?: string
  /** The gateway's name in the client's own configuration. */
  providerName: string
  onEditRoutes?: () => void
  onViewLogs?: () => void
}

function Step({
  index,
  title,
  children,
}: {
  index: number
  title: string
  children: ReactNode
}) {
  return (
    <li className="flex gap-space-md">
      <span
        aria-hidden="true"
        className="flex size-6 shrink-0 items-center justify-center rounded-radius-full bg-fill-muted text-xs font-medium text-fg-muted tabular-nums"
      >
        {index}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-space-sm">
        <h3 className="text-sm leading-6 font-medium text-fg">{title}</h3>
        {children}
      </div>
    </li>
  )
}

/**
 * Setting one coding agent up against the gateway, as steps: pick the models,
 * take the configuration, run it and see the first call arrive.
 */
export function ClientSetup({
  client,
  baseUrl,
  models,
  apiKey,
  hasKey,
  keyId,
  providerName,
  onEditRoutes,
  onViewLogs,
}: ClientSetupProps) {
  const { t } = useTranslation()
  const offered = clientModels(client, models)
  const claude = client === 'claude-code'
  // Claude Code is told a long context by a mark on the name.
  const nameOf = claude
    ? claudeCodeModelName
    : (model: GatewayCatalogModel) => model.call_name
  const [model, setModel] = useState(() =>
    offered[0] ? nameOf(offered[0]) : '',
  )
  const [fastModel, setFastModel] = useState('')
  const [sent, setSent] = useState(false)
  const root = gatewayRoot(baseUrl)
  const setup = { root, apiKey, model, fastModel }

  const importToCcSwitch = () => {
    // Built on the click: a link with the key in it never sits in the page.
    window.location.assign(
      ccSwitchLink({ client, name: providerName, ...setup }),
    )
    setSent(true)
  }

  const samples = claude
    ? [
        {
          id: 'settings',
          label: 'settings.json',
          code: claudeCodeSettings(setup),
          note: t(`${CLIENTS}.claudeCode.settingsNote`),
        },
        {
          id: 'shell',
          label: 'macOS / Linux',
          code: claudeCodeShell(setup),
          note: t(`${CLIENTS}.sessionNote`),
        },
        {
          id: 'powershell',
          label: 'PowerShell',
          code: claudeCodePowershell(setup),
          note: t(`${CLIENTS}.sessionNote`),
        },
      ]
    : [
        {
          id: 'shell',
          label: 'macOS / Linux',
          code: codexShell(apiKey),
          note: t(`${CLIENTS}.codex.keyNote`, { name: CODEX_KEY_VARIABLE }),
        },
        {
          id: 'powershell',
          label: 'PowerShell',
          code: codexPowershell(apiKey),
          note: t(`${CLIENTS}.codex.keyNote`, { name: CODEX_KEY_VARIABLE }),
        },
      ]

  // Codex has one step more: its configuration file and its key are apart.
  const extra = claude ? 0 : 1
  return (
    <ol className="flex flex-col gap-space-lg">
      <Step index={1} title={t(`${CLIENTS}.steps.model`)}>
        {offered.length === 0 ? (
          <p
            role="note"
            className="rounded-radius-md border border-warning-line bg-warning-soft p-space-md text-sm text-fg"
          >
            {t(`${CLIENTS}.${claude ? 'claudeCode' : 'codex'}.noModels`)}
          </p>
        ) : (
          <div className="grid gap-space-sm sm:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-space-2xs text-xs text-fg-muted">
              {t(`${CLIENTS}.model`)}
              <ModelChoice
                models={offered}
                value={model}
                nameOf={nameOf}
                allowClear={claude}
                ariaLabel={t(`${CLIENTS}.model`)}
                placeholder={t(`${CLIENTS}.modelByRoutes`)}
                onChange={setModel}
              />
            </div>
            {claude ? (
              <div className="flex min-w-0 flex-col gap-space-2xs text-xs text-fg-muted">
                {t(`${CLIENTS}.fastModel`)}
                <ModelChoice
                  models={offered}
                  value={model ? fastModel : ''}
                  nameOf={(item) => item.call_name}
                  allowClear
                  disabled={!model}
                  ariaLabel={t(`${CLIENTS}.fastModel`)}
                  placeholder={t(`${CLIENTS}.fastModelSame`)}
                  onChange={setFastModel}
                />
              </div>
            ) : null}
          </div>
        )}
        <p className="text-xs text-fg-subtle">
          {t(`${CLIENTS}.${claude ? 'claudeCode' : 'codex'}.modelHint`)}{' '}
          {claude && onEditRoutes ? (
            <Button
              variant="link"
              size="sm"
              className="h-auto min-h-0 px-0 py-0 text-xs"
              onClick={onEditRoutes}
            >
              {t(`${CLIENTS}.editRoutes`)}
            </Button>
          ) : null}
        </p>
      </Step>

      {claude ? null : (
        <Step index={2} title={t(`${CLIENTS}.steps.codexConfig`)}>
          <CodeSamples
            label={t(`${CLIENTS}.samplesLabel`)}
            copyLabel={t(`${CLIENTS}.copyConfig`)}
            samples={[
              {
                id: 'config',
                label: '~/.codex/config.toml',
                code: codexConfig({ root, name: providerName, model }),
                note: t(`${CLIENTS}.codex.configNote`),
              },
            ]}
          />
        </Step>
      )}

      <Step
        index={2 + extra}
        title={t(
          claude
            ? `${CLIENTS}.steps.claudeConfig`
            : `${CLIENTS}.steps.codexKey`,
        )}
      >
        {hasKey ? null : (
          <p className="text-xs text-fg-subtle">
            {t(`${CLIENTS}.placeholderKey`, { key: apiKey })}
          </p>
        )}
        <CodeSamples
          label={t(`${CLIENTS}.samplesLabel`)}
          copyLabel={t(`${CLIENTS}.copyConfig`)}
          samples={samples}
        />
        {hasKey ? (
          <div className="flex flex-wrap items-center gap-x-space-md gap-y-space-xs rounded-radius-md border border-line-subtle p-space-sm">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={sent}
              leftIcon={
                <ExternalLink className="size-icon-sm" aria-hidden="true" />
              }
              onClick={importToCcSwitch}
            >
              {t(
                sent
                  ? `${CLIENTS}.ccSwitch.sent`
                  : `${CLIENTS}.ccSwitch.import`,
              )}
            </Button>
            <p className="min-w-0 flex-1 basis-60 text-xs text-fg-subtle">
              {t(`${CLIENTS}.ccSwitch.hint`)}{' '}
              <a
                href={CC_SWITCH_SITE}
                target="_blank"
                rel="noopener noreferrer"
                className="text-accent-fg underline-offset-2 hover:underline"
              >
                {t(`${CLIENTS}.ccSwitch.download`)}
              </a>
            </p>
          </div>
        ) : null}
      </Step>

      <Step
        index={3 + extra}
        title={t(`${CLIENTS}.steps.run`, {
          command: claude ? 'claude' : 'codex',
        })}
      >
        <ClientSeen client={client} keyId={keyId} onViewLogs={onViewLogs} />
      </Step>
    </ol>
  )
}

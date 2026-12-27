import { useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { adminAPI } from '@/api/admin'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { toast } from '@/lib/toast'
import { SandboxField } from './sandbox-field'
import { SandboxTerminal } from './sandbox-terminal'
import { sandboxReceipt, sandboxRequestFailure } from './sandbox-receipt'
import {
  publicSandboxConfig,
  sandboxSubmitConfig,
  type SshAuthMode,
} from './config-values'
import type { SandboxConfig, SandboxSchema, SandboxValue } from './types'

export function SandboxForm({
  saved,
  schema,
  available,
}: {
  saved: SandboxConfig
  schema: SandboxSchema
  available: boolean
}) {
  const { t } = useTranslation()
  const cache = useQueryClient()
  const [values, setValues] = useState<Record<string, SandboxValue>>(
    saved.config,
  )
  const [cleared, setCleared] = useState<string[]>([])
  const [authMode, setAuthMode] = useState<SshAuthMode>(
    saved.configured_secrets.includes('private_key')
      ? 'private_key'
      : 'password',
  )
  const [setActive, setSetActive] = useState(
    saved.active_provider_type === saved.provider_type,
  )
  const provider = saved.provider_type
  const changedTenkiEndpoint =
    provider === 'tenki' && values.base_url !== saved.config.base_url
  const missingTenkiKey =
    provider === 'tenki' &&
    (changedTenkiEndpoint ||
      !saved.configured_secrets.includes('api_key') ||
      cleared.includes('api_key')) &&
    !String(values.api_key ?? '').trim()
  const submit = () =>
    sandboxSubmitConfig(values, schema, provider, authMode, cleared)
  const trigger = useRef<HTMLButtonElement>(null)
  const inFlight = useRef(false)
  const [tested, setTested] = useState<{
    saved: SandboxConfig
    schema: SandboxSchema
  }>()
  const actionOptions = {
    gcTime: 0,
    retry: false,
    networkMode: 'always' as const,
    meta: { errorFeedback: MutationErrorFeedback.Local },
    onSettled: () => {
      inFlight.current = false
    },
  }
  const test = useMutation({
    ...actionOptions,
    mutationFn: async () => {
      const config = submit()
      try {
        const response = await adminAPI.testSandboxConnection(provider, config)
        return sandboxReceipt(response, config, schema)
      } catch (error) {
        return sandboxRequestFailure(error)
      }
    },
  })
  const save = useMutation({
    ...actionOptions,
    mutationFn: async () => {
      const data = await adminAPI
        .saveSandboxConfig(provider, submit(), setActive)
        .catch(() => undefined)
      const savedConfig = publicSandboxConfig(data, provider)
      if (!savedConfig) throw new Error('Sandbox save failed')
      return savedConfig
    },
    onSuccess: async (data) => {
      setValues(data.config)
      setCleared([])
      setAuthMode(
        data.configured_secrets.includes('private_key')
          ? 'private_key'
          : 'password',
      )
      setSetActive(data.active_provider_type === data.provider_type)
      await cache.invalidateQueries({ queryKey: ['admin', 'sandbox'] })
      toast.success(t('sandbox.saved'))
    },
  })
  const busy = save.isPending || test.isPending
  function resetFeedback() {
    test.reset()
    save.reset()
  }
  function changeAuthMode(value: string) {
    if (busy || !available) return
    const mode = value as SshAuthMode
    const inactive =
      mode === 'password' ? ['private_key', 'passphrase'] : ['password']
    setAuthMode(mode)
    setValues((previous) =>
      Object.fromEntries(
        Object.entries(previous).filter(([key]) => !inactive.includes(key)),
      ),
    )
    setCleared((previous) => [...new Set([...previous, ...inactive])])
    resetFeedback()
  }
  function renderField(name: string) {
    const field = schema[name]
    return (
      <SandboxField
        key={name}
        name={name}
        field={field}
        value={values[name]}
        savedSecret={
          saved.configured_secrets.includes(name) &&
          !cleared.includes(name) &&
          !(changedTenkiEndpoint && name === 'api_key')
        }
        onChange={(value) => {
          if (busy || !available) return
          setValues((previous) => {
            const next = { ...previous, [name]: value }
            // A key typed for one endpoint must never accompany another.
            if (provider === 'tenki' && name === 'base_url') delete next.api_key
            return next
          })
          setCleared((previous) => previous.filter((key) => key !== name))
          resetFeedback()
        }}
        onClear={() => {
          if (busy || !available) return
          setCleared((previous) => [...new Set([...previous, name])])
          setValues((previous) => ({ ...previous, [name]: '' }))
          resetFeedback()
        }}
      />
    )
  }
  const runtime = Object.keys(schema).filter(
    (name) => !schema[name].readonly && schema[name].scope !== 'deployment',
  )
  const deployment = Object.keys(schema).filter(
    (name) => schema[name].readonly || schema[name].scope === 'deployment',
  )
  const authFields = new Set(['password', 'private_key', 'passphrase'])
  const currentTest =
    available && tested?.saved === saved && tested.schema === schema
  return (
    <form
      className="space-y-space-lg"
      onSubmit={(event) => {
        event.preventDefault()
        if (busy || !available || missingTenkiKey || inFlight.current) return
        inFlight.current = true
        test.reset()
        save.mutate()
      }}
    >
      {provider === 'local' ? (
        <p className="rounded-radius-lg bg-warning-soft p-space-base text-sm text-fg-muted">
          {t('sandbox.localWarning')}
        </p>
      ) : null}
      {provider === 'ssh' ? (
        <p className="text-sm text-fg-muted">{t('sandbox.sshHint')}</p>
      ) : null}
      {saved.environment_overrides.length > 0 ? (
        <p className="text-sm text-fg-muted">
          {t('sandbox.overrides', {
            fields: saved.environment_overrides.join(', '),
          })}
        </p>
      ) : null}
      <fieldset
        disabled={busy || !available}
        className="min-w-0 space-y-space-lg"
      >
        <legend className="mb-space-base font-medium">
          {t('sandbox.runtime')}
        </legend>
        <div className="grid min-w-0 gap-space-md md:grid-cols-2">
          {runtime
            .filter((name) => provider !== 'ssh' || !authFields.has(name))
            .map(renderField)}
        </div>
        {provider === 'ssh' ? (
          <div className="space-y-space-md rounded-radius-lg border border-line-subtle p-space-base">
            <h3 className="text-sm font-medium">
              {t('sandbox.authentication')}
            </h3>
            <Tabs value={authMode} onValueChange={changeAuthMode}>
              <TabsList>
                <TabsTrigger value="password">
                  {t('sandbox.password')}
                </TabsTrigger>
                <TabsTrigger value="private_key">
                  {t('sandbox.privateKey')}
                </TabsTrigger>
              </TabsList>
              <TabsContent value="password">
                {renderField('password')}
              </TabsContent>
              <TabsContent value="private_key" className="space-y-space-md">
                {['private_key', 'passphrase'].map(renderField)}
              </TabsContent>
            </Tabs>
          </div>
        ) : null}
        <div className="flex items-center gap-space-sm">
          <Switch
            id="sandbox-set-active"
            checked={setActive}
            onCheckedChange={(value) => {
              if (busy || !available) return
              setSetActive(value)
              resetFeedback()
            }}
          />
          <Label htmlFor="sandbox-set-active">{t('sandbox.useProvider')}</Label>
        </div>
      </fieldset>
      <div className="space-y-space-sm">
        <div className="flex flex-wrap items-center gap-space-sm">
          <Button
            type="submit"
            disabled={busy || !available || missingTenkiKey}
          >
            {save.isPending ? t('sandbox.saving') : t('sandbox.save')}
          </Button>
          <Button
            ref={trigger}
            type="button"
            variant="outline"
            disabled={save.isPending || !available || missingTenkiKey}
            aria-disabled={busy || !available || missingTenkiKey || undefined}
            aria-busy={test.isPending || undefined}
            aria-describedby={available ? 'sandbox-test-hint' : undefined}
            onClick={(event) => {
              if (
                busy ||
                !available ||
                missingTenkiKey ||
                inFlight.current ||
                event.detail > 1
              )
                return
              if (!event.currentTarget.form?.reportValidity()) return
              inFlight.current = true
              save.reset()
              setTested({ saved, schema })
              test.mutate()
            }}
          >
            {test.isPending ? t('sandbox.testing') : t('sandbox.test')}
          </Button>
        </div>
        {available && (
          <p
            id="sandbox-test-hint"
            className="text-xs leading-relaxed text-fg-muted"
          >
            {t('sandbox.testHint')}
          </p>
        )}
      </div>
      {!available ? (
        <p aria-live="polite" className="text-sm text-warning-fg">
          {t(
            provider === 'local'
              ? 'sandbox.localDisabled'
              : 'sandbox.unavailable',
          )}
        </p>
      ) : null}
      {save.error ? (
        <p role="alert" className="text-sm text-danger-fg">
          {t('sandbox.saveFailed')}
        </p>
      ) : null}
      {currentTest && (test.isPending || test.data) ? (
        <SandboxTerminal
          key={test.submittedAt}
          trigger={trigger}
          receipt={test.data}
        />
      ) : null}
      {deployment.length > 0 ? (
        <details className="space-y-space-md rounded-radius-lg border border-line-subtle p-space-base">
          <summary className="cursor-pointer font-medium">
            {t('sandbox.deployment')}
          </summary>
          <p className="text-sm text-fg-muted">{t('sandbox.deploymentHint')}</p>
          <div className="grid gap-space-md md:grid-cols-2">
            {deployment.map(renderField)}
          </div>
        </details>
      ) : null}
    </form>
  )
}

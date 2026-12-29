import { useId, useRef, useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { apiClient } from '@/api/client'
import { useAuthStore } from '@/stores/auth'
import { langfuseAPI } from '@/api/langfuse'
import { SettingRow, SettingSection } from '@/components/patterns/setting-row'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { getMutationErrorNotice } from '@/lib/mutation-error-feedback'
import { SETTINGS_CARD } from '../components/settings-card'

type Action = 'connect' | 'replace' | 'disconnect'

const ownerKey = (state: ReturnType<typeof useAuthStore.getState>) =>
  JSON.stringify([state.user?.id, state.user?.tenant_id])

export function LangfuseSection() {
  const owner = useAuthStore(ownerKey)
  return <LangfuseProject key={owner} owner={owner} />
}

function LangfuseProject({ owner }: { owner: string }) {
  const [alreadyDisconnected, setAlreadyDisconnected] = useState(false)
  const inflight = useRef(false)
  const { t } = useTranslation()
  const [action, setAction] = useState<Action | null>(null)
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)
  const formId = useId()
  // Reading the project contacts the external host. Only do it on request.
  const project = useQuery({
    queryKey: ['settings', 'langfuse', owner],
    queryFn: ({ signal }) => langfuseAPI.get(signal),
    enabled: false,
    retry: false,
    gcTime: 0,
  })
  const state = project.isError ? undefined : project.data
  const connected = state?.status === 'connected'
  const configured = state && state.status !== 'empty'
  const label = project.isError
    ? t('settings.langfuse.loadFailed')
    : state?.status === 'empty' && alreadyDisconnected
      ? t('settings.langfuse.alreadyDisconnected')
      : state
        ? t(`settings.langfuse.${state.status}`)
        : t('settings.langfuse.checkHint')
  const edit = (next: Action | null) => {
    if (!pending) {
      setAction(next)
      setFailed(false)
    }
  }
  async function perform(request: () => Promise<unknown>) {
    if (inflight.current) return
    inflight.current = true
    const session = apiClient.captureOwner()
    const current = () =>
      session() && ownerKey(useAuthStore.getState()) === owner
    setPending(true)
    setFailed(false)
    try {
      const result = await request()
      if (!current()) return
      setAlreadyDisconnected(result === false)
      setAction(null)
      await project.refetch()
    } catch (error) {
      if (current() && getMutationErrorNotice(error)) setFailed(true)
    } finally {
      inflight.current = false
      setPending(false)
    }
  }
  // Read keys only on submission. The form unmounts on cancel or success.
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    void perform(() =>
      langfuseAPI.save(
        {
          host: String(data.get('host') ?? ''),
          public_key: String(data.get('public_key') ?? ''),
          secret_key: String(data.get('secret_key') ?? ''),
        },
        action === 'replace',
      ),
    )
  }
  const submitLabel = t(
    configured ? 'settings.langfuse.replace' : 'settings.langfuse.connect',
  )
  const busy = pending || project.isFetching
  return (
    <SettingSection
      className={SETTINGS_CARD}
      title={t('settings.langfuse.title')}
      description={t('settings.langfuse.scope')}
    >
      <SettingRow
        label={
          <span role={project.isError ? 'alert' : 'status'}>
            {project.isFetching ? t('common.loading') : label}
          </span>
        }
        description={
          connected ? (
            <span className="[overflow-wrap:anywhere]">
              {state.project_name} · {state.host}
            </span>
          ) : undefined
        }
      >
        <div className="flex flex-wrap justify-end gap-space-sm">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => {
              setAlreadyDisconnected(false)
              void project.refetch()
            }}
          >
            {t(
              project.isError
                ? 'common.retry'
                : state
                  ? 'common.refresh'
                  : 'settings.langfuse.check',
            )}
          </Button>
          {configured && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => edit('disconnect')}
            >
              {t('settings.langfuse.disconnect')}
            </Button>
          )}
          {state && (
            <Button
              type="button"
              size="sm"
              disabled={busy}
              onClick={() => edit(configured ? 'replace' : 'connect')}
            >
              {submitLabel}
            </Button>
          )}
        </div>
      </SettingRow>
      {(action === 'connect' || action === 'replace') && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) edit(null)
          }}
        >
          <DialogContent
            size="lg"
            showCloseButton={!pending}
            closeOnOverlayClick={!pending}
          >
            <DialogHeader>
              <DialogTitle>{submitLabel}</DialogTitle>
              <DialogDescription>
                {t(
                  action === 'replace'
                    ? 'settings.langfuse.rotateHint'
                    : 'settings.langfuse.setupHint',
                )}
              </DialogDescription>
            </DialogHeader>
            <form id={formId} onSubmit={save} autoComplete="off">
              <DialogBody className="space-y-space-base">
                <Input
                  label={t('settings.langfuse.host')}
                  name="host"
                  type="url"
                  defaultValue={connected ? state.host : ''}
                  required
                  disabled={pending}
                  autoComplete="off"
                  spellCheck={false}
                />
                <Input
                  label={t('settings.langfuse.publicKey')}
                  name="public_key"
                  type="password"
                  required
                  disabled={pending}
                  autoComplete="new-password"
                  spellCheck={false}
                />
                <Input
                  label={t('settings.langfuse.secretKey')}
                  name="secret_key"
                  type="password"
                  required
                  disabled={pending}
                  autoComplete="new-password"
                  spellCheck={false}
                />
                {failed && (
                  <p role="alert" className="text-sm text-danger-fg">
                    {t('settings.langfuse.saveFailed')}
                  </p>
                )}
              </DialogBody>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => edit(null)}
                  disabled={pending}
                >
                  {t('common.cancel')}
                </Button>
                <Button type="submit" form={formId} loading={pending}>
                  {submitLabel}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}
      <ConfirmDialog
        open={action === 'disconnect'}
        onOpenChange={(open) => {
          if (!open) edit(null)
        }}
        variant="destructive"
        pending={pending}
        title={t('settings.langfuse.disconnectTitle')}
        description={t('settings.langfuse.disconnectHint')}
        confirmLabel={t('settings.langfuse.disconnect')}
        onConfirm={() => void perform(langfuseAPI.remove)}
      >
        {connected && (
          <p className="[overflow-wrap:anywhere]">
            {state.project_name} · {state.host}
          </p>
        )}
        {failed && (
          <p role="alert" className="text-danger-fg">
            {t('settings.langfuse.disconnectFailed')}
          </p>
        )}
      </ConfirmDialog>
    </SettingSection>
  )
}

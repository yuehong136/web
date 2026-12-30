import { useState } from 'react'
import { useAuthStore } from '@/stores/auth'
import { useTranslation } from 'react-i18next'
import { ExternalLink, RefreshCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { providerLinks } from '../constants'
import type { ApiKeyModalProps } from './api-key-modal-utils'
import { ModelConfigurationHeader } from './model-configuration-header'
import { ProviderFormFields } from './provider-form-fields'
import {
  changeProviderDraft,
  createProviderDraft,
  isLocalProvider,
  offersImageOnlyConnection,
  type ProviderDraft,
} from './provider-form-schema'
import { useProviderFormActions } from './use-provider-form-actions'
import { useProviderFeedback } from './use-provider-feedback'

export function ApiKeyModal(props: ApiKeyModalProps) {
  const owner = useAuthStore(
    (state) => `${state.user?.id ?? ''}:${state.user?.tenant_id ?? ''}`,
  )
  return props.isOpen ? (
    <ApiKeyModalForm
      key={`${owner}:${props.providerName}:${props.initialValues?.name ?? ''}`}
      {...props}
    />
  ) : null
}

function ApiKeyModalForm(props: ApiKeyModalProps) {
  const { t } = useTranslation()
  const { providerName: provider, initialValues, onClose } = props
  const [draft, setDraft] = useState(() => {
    if (props.staged) return props.staged
    const created = createProviderDraft(
      provider,
      initialValues,
      props.defaultUrl,
    )
    return props.initialKey ? { ...created, apiKey: props.initialKey } : created
  })
  const [showKey, setShowKey] = useState(false)
  const [toolsChanged, setToolsChanged] = useState(false)
  const local = isLocalProvider(provider, props.isLocal)
  const actions = useProviderFormActions(props, draft, local, toolsChanged)
  const scrollArea = useProviderFeedback<HTMLFieldSetElement>(
    actions.error || actions.verified,
  )
  const change = <K extends keyof ProviderDraft>(
    name: K,
    value: ProviderDraft[K],
  ) => {
    actions.invalidate()
    if (name === 'isTools') setToolsChanged(true)
    if (provider === 'StepFun' && name === 'baseUrl') setShowKey(false)
    setDraft((current) => {
      const next = changeProviderDraft(current, name, value)
      if (
        (provider === 'SoMark' ||
          provider === 'XunFei Spark' ||
          provider === 'StepFun') &&
        name === 'baseUrl' &&
        value !== current.baseUrl
      ) {
        next.apiKey = ''
        if (provider === 'XunFei Spark') {
          next.sparkApiKey = ''
          next.sparkApiSecret = ''
        }
      }
      return next
    })
  }
  const { docs } = providerLinks(provider)
  const paddle = provider === 'PaddleOCR'
  const imageCheck =
    provider === 'BFL' ||
    (offersImageOnlyConnection(provider) && !!draft.modelName.trim()) ||
    draft.modelType.split(',')[0] === 'image_generation'
  const title = paddle
    ? t('settings.models.paddleOCR.title')
    : local
      ? t(
          `settings.models.localModel.${initialValues ? 'editTitle' : 'addTitle'}`,
          { provider },
        )
      : t('settings.models.form.title', { provider })
  return (
    <Dialog open={props.isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        size="md"
        placement="side"
        modal
        closeOnOverlayClick={false}
      >
        <ModelConfigurationHeader
          provider={provider}
          title={title}
          description={t(
            provider === 'Kling'
              ? 'settings.models.connection.klingDescription'
              : paddle
                ? 'settings.models.paddleOCR.description'
                : provider === 'Mistral OCR'
                  ? 'settings.models.mistralOcr.description'
                  : provider === 'SoMark'
                    ? 'settings.models.somark.description'
                    : 'settings.models.localModel.description',
          )}
        />
        <fieldset
          ref={scrollArea}
          disabled={!!actions.busy}
          onChangeCapture={actions.invalidate}
          className="min-h-0 min-w-0 flex-1 space-y-space-base overflow-y-auto px-space-lg py-space-base"
        >
          <ProviderFormFields
            provider={provider}
            draft={draft}
            local={local}
            editing={!!initialValues}
            showKey={showKey}
            setShowKey={setShowKey}
            change={change}
          />
          {typeof props.children === 'function'
            ? props.children(() => {
                if (provider === 'StepFun') {
                  setShowKey(false)
                  change('apiKey', '')
                } else actions.invalidate()
              }, draft.baseUrl)
            : props.children}
          {provider === 'Kling' && (
            <p className="text-sm leading-relaxed text-fg-muted">
              {t('settings.models.connection.klingProbe')}
            </p>
          )}
          {imageCheck && provider !== 'Kling' && (
            <p className="text-sm text-fg-muted">
              {t('settings.models.connection.imageProbe')}
            </p>
          )}
          {draft.modelType === 'video_generation' && provider !== 'Kling' && (
            <p className="text-sm text-fg-muted">
              {t('settings.models.connection.videoProbe')}
            </p>
          )}
          {actions.error && (
            <p
              role="alert"
              className="rounded-radius-lg border border-danger-line bg-danger-soft p-space-sm text-sm text-danger-fg"
            >
              {actions.error}
            </p>
          )}
          {actions.verified !== null && (
            <div
              role="status"
              className="space-y-space-xs rounded-radius-lg border border-line-subtle bg-sunken p-space-sm"
            >
              <p
                className={
                  actions.verified
                    ? 'text-sm text-success-fg'
                    : 'text-sm text-danger-fg'
                }
              >
                {t(
                  `settings.models.connection.${actions.verified ? 'valid' : 'invalid'}`,
                )}
              </p>
              {provider !== 'Kling' && (
                <p className="text-xs text-fg-muted">
                  {t('settings.models.connection.scope')}
                </p>
              )}
            </div>
          )}
        </fieldset>
        <DialogFooter className="flex-col gap-space-base sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-space-base">
            {docs && (
              <a
                href={docs}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-space-xs text-sm text-accent-fg hover:underline"
              >
                {t('settings.models.paddleOCR.documentation')}
                <ExternalLink className="size-icon-xs" />
              </a>
            )}
            {props.onVerify && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => void actions.run('verify')}
                aria-disabled={!!actions.busy}
                aria-busy={actions.busy === 'verify'}
                className="aria-disabled:pointer-events-none aria-disabled:opacity-50"
              >
                <RefreshCcw
                  className={
                    actions.busy === 'verify'
                      ? 'size-icon-sm animate-spin'
                      : 'size-icon-sm'
                  }
                />
                {t('settings.models.connection.validate')}
              </Button>
            )}
          </div>
          <div className="flex flex-wrap justify-end gap-space-sm">
            <Button
              variant="outline"
              onClick={onClose}
              disabled={!!actions.busy}
            >
              {t('common.cancel')}
            </Button>
            {props.onStage && (
              <Button
                variant={props.stageOnly ? 'default' : 'outline'}
                disabled={!!actions.busy}
                onClick={() => void actions.run('stage')}
              >
                {t(
                  props.staged
                    ? 'settings.models.batch.apply'
                    : 'settings.models.batch.stage',
                )}
              </Button>
            )}
            {!props.stageOnly && (
              <Button
                onClick={() => void actions.run('save')}
                disabled={!!actions.busy}
              >
                {t(
                  actions.busy === 'save'
                    ? 'settings.models.paddleOCR.saving'
                    : 'common.save',
                )}
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

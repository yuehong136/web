import { ModelOwner } from '@/hooks/model-owner'
import { useCallback, useContext, useSyncExternalStore } from 'react'
import { QueryClientContext } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Bot } from 'lucide-react'
import { ProviderIcon } from '@/components/ui/provider-icon'
import {
  resolveMessageModelIdentity,
  type ModelIdentitySnapshot,
} from '@/lib/model-identity'
import type { MyLLMProvider } from '@/stores/model'
import { llmKeys } from '@/hooks/use-llm-request'

const EMPTY: MyLLMProvider = {}
const noop = () => {}

/** Identity may use authorized cached metadata; rendering never probes a provider. */
export function useModelIdentity(snapshot: ModelIdentitySnapshot) {
  const client = useContext(QueryClientContext)
  const owner = useContext(ModelOwner)
  const subscribe = useCallback(
    (notify: () => void) => {
      if (!client) return noop
      const key = llmKeys.myLLMs(owner)
      // Query creation can notify the cache during another component's render.
      // Only reread the model list, after the current render has returned.
      return client.getQueryCache().subscribe(({ type, query }) => {
        if (type !== 'added' && type !== 'removed' && type !== 'updated') return
        if (
          query.queryKey.length === key.length &&
          key.every((part, index) => part === query.queryKey[index])
        ) {
          queueMicrotask(notify)
        }
      })
    },
    [client, owner],
  )
  const providers = useSyncExternalStore(
    subscribe,
    () => {
      const query = client?.getQueryState<MyLLMProvider>(llmKeys.myLLMs(owner))
      return owner && query?.status === 'error' ? EMPTY : (query?.data ?? EMPTY)
    },
    () => EMPTY,
  )
  return resolveMessageModelIdentity(snapshot, providers)
}
export function ModelIdentityLogo(snapshot: ModelIdentitySnapshot) {
  const { provider } = useModelIdentity(snapshot)
  return <ModelLogo provider={provider} />
}
function ModelLogo({ provider }: { provider?: string }) {
  return provider ? (
    <ProviderIcon provider={provider} size={24} className="size-6" />
  ) : (
    <Bot aria-hidden className="size-6 text-fg-muted" />
  )
}
export function ModelIdentity({
  showLogo = true,
  ...snapshot
}: ModelIdentitySnapshot & { showLogo?: boolean }) {
  const { t } = useTranslation()
  const identity = useModelIdentity(snapshot)
  return (
    <span
      className="inline-flex min-w-0 items-center gap-space-xs text-fg"
      data-model-identity
    >
      {showLogo && <ModelLogo provider={identity.provider} />}
      <span className="min-w-0 break-words">
        {identity.label ??
          t(
            snapshot.reference
              ? 'common.modelPicker.savedModel'
              : 'chat.transcript.assistant',
          )}
      </span>
    </span>
  )
}
export function modelMessageProps(snapshot?: ModelIdentitySnapshot) {
  return {
    header: <ModelIdentity {...snapshot} showLogo={false} />,
    avatar: <ModelIdentityLogo {...snapshot} />,
  }
}

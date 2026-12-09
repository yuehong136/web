import { Bot } from 'lucide-react'
import { EntityAvatar } from '@/components/patterns/entity-avatar'
import { ProviderLogo } from '@/components/patterns/provider-logo'
import type { DialogApp } from '@/types/api'
import type { MyLLMProvider } from '@/stores/model'
import {
  homeMessageIdentity,
  resolveHomeModelIdentity,
} from '../utils/model-identity'
import type { ChatMessage } from '../types'

/** What names the model of an answer; both fields outlive its streamed text. */
export type HomeAnswerSource = Pick<
  ChatMessage,
  'contextManifest' | 'modelIdentity'
>

interface HomeThreadIdentityInput {
  app?: DialogApp
  /** The latest answer in the thread, if it has one. */
  latest?: HomeAnswerSource | null
  providers: MyLLMProvider
  selectedModelId: string
}

/**
 * Who answers this conversation, shown once in the header: the selected app,
 * or the model of the latest answer (else the model chosen for the next turn).
 * Returns null when nothing can be named.
 */
export function renderHomeThreadIdentity({
  app,
  latest,
  providers,
  selectedModelId,
}: HomeThreadIdentityInput) {
  if (app)
    return (
      <>
        <EntityAvatar name={app.name} src={app.icon} seed={app.id} size="2xs" />
        <span className="truncate">{app.name}</span>
      </>
    )
  const identity = latest
    ? homeMessageIdentity(
        latest.contextManifest,
        providers,
        latest.modelIdentity,
      )
    : resolveHomeModelIdentity(providers, selectedModelId)
  if (!identity.label) return null
  return (
    <>
      {identity.provider ? (
        <ProviderLogo provider={identity.provider} size="xs" tile={false} />
      ) : (
        <Bot aria-hidden="true" className="size-icon-xs" />
      )}
      <span className="truncate">{identity.label}</span>
    </>
  )
}

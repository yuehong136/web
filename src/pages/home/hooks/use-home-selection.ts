import { useMemo } from 'react'
import { ROUTES } from '@/constants'
import { useDialogAppById } from '@/hooks/use-dialog-apps'
import { conversationFailure } from '@/lib/chat/conversation-failure'
import { useConversationAddress } from '@/lib/conversation-address'
import { useHomeStore } from '@/stores/home'
import type { MCPServer } from '@/types/mcp'

const NO_IDS: string[] = []
const NO_SERVERS: MCPServer[] = []

/**
 * What answers the next question: the app of the conversation at this address,
 * or what the composer was set to for a new one. The app is known by its id
 * before it has been read, and nothing can be sent until then.
 */
export function useHomeSelection() {
  const address = useConversationAddress(ROUTES.HOME)
  const { selectedApps, selectedMCPIds, selectedMCPServers, selectedModelId } =
    useHomeStore()
  const chosen = selectedApps[0]
  const { conversationId } = address
  const openAppId = conversationId ? address.appId : null
  const isChosen = chosen?.id === openAppId
  const found = useDialogAppById(isChosen ? null : openAppId)
  const app = openAppId && !isChosen ? found.app : chosen
  const appId = openAppId ?? chosen?.id ?? null
  const apps = useMemo(() => (app ? [app] : []), [app])
  return {
    conversationId,
    /** The address names no conversation, but is not that of a new one. */
    isBroken: address.isBroken || (!!address.appId && !conversationId),
    appId,
    app,
    apps,
    appFailure: found.error && conversationFailure(found.error),
    readApp: found.refetch,
    // Connectors belong to conversations with a model.
    mcpIds: openAppId ? NO_IDS : selectedMCPIds,
    mcpServers: openAppId ? NO_SERVERS : selectedMCPServers,
    modelId: selectedModelId,
  }
}

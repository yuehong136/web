import { useState } from 'react'
import { useDialogApps } from '@/hooks/use-dialog-apps'
import { requestOwner } from '@/lib/request-identity'
import { useAuthStore } from '@/stores/auth'

// Navigation survives a change of app. The draft, queue, uploads and both
// kinds of chat stay inside the workspace owned by the resolved app.
export function useExploreScope() {
  const identity = useAuthStore(requestOwner)
  const apps = useDialogApps()
  const [choice, setSelectedApp] = useState<string>()
  const [mode, setMode] = useState<'chat' | 'market'>('chat')
  const [comparing, setComparing] = useState(false)
  const [settingsPanelOpen, setSettingsPanelOpen] = useState(false)

  // Pin a live default across list reordering. An explicit empty choice
  // means direct chat, even if an app becomes available later.
  const active = apps.data?.filter((app) => app.status === '1')
  const current =
    choice === ''
      ? undefined
      : (active?.find((app) => app.id === choice) ?? active?.[0])
  if (
    !apps.isLoading &&
    !apps.isError &&
    choice !== '' &&
    choice !== current?.id
  ) {
    setSelectedApp(current?.id)
  }

  const selectedApp = current?.id ?? ''
  const owner = current ? current.tenant_id || null : undefined
  return {
    apps,
    pending: choice === undefined && apps.isLoading,
    selectedApp,
    setSelectedApp,
    owner,
    workspaceKey: JSON.stringify([identity, owner, selectedApp]),
    mode,
    setMode,
    comparing,
    setComparing,
    settingsPanelOpen,
    setSettingsPanelOpen,
  }
}

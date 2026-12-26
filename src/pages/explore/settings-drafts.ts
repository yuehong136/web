import { create } from 'zustand'
import type { ChatSettings } from '@/components/chat/chat-settings.types'
import { sameRequestIdentity } from '@/lib/request-identity'
import { createTabGuard } from '@/lib/tab-guard'
import { useAuthStore } from '@/stores/auth'

export interface SettingsDraft {
  /** The saved settings these edits started from. */
  base: ChatSettings
  settings: ChatSettings
}

interface SettingsDraftsState {
  /** Unsaved settings by app. In memory only: they may hold an API key. */
  drafts: Record<string, SettingsDraft>
  setDraft: (appId: string, draft: SettingsDraft | null) => void
}

/** Outlives the page, so that a look into Studio or another app loses nothing. */
export const useSettingsDrafts = create<SettingsDraftsState>((set) => ({
  drafts: {},
  setDraft: (appId, draft) =>
    set((state) => {
      if (draft) return { drafts: { ...state.drafts, [appId]: draft } }
      if (!state.drafts[appId]) return state
      const { [appId]: _dropped, ...drafts } = state.drafts
      return { drafts }
    }),
}))

const guardTab = createTabGuard()
useSettingsDrafts.subscribe(({ drafts }) =>
  guardTab(Object.keys(drafts).length > 0),
)

useAuthStore.subscribe((next, previous) => {
  if (!sameRequestIdentity(next, previous))
    useSettingsDrafts.setState({ drafts: {} })
})

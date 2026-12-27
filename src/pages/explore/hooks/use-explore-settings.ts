import { useMemo, useState } from 'react'
import type { ChatSettings } from '@/components/chat/chat-settings.types'
import { useChatSettings } from '@/hooks/use-chat-settings'
import { rebaseEdits, sameContent } from '@/lib/rebase-edits'
import { useSettingsDrafts } from '../settings-drafts'

/**
 * The settings of the selected app: `saved` is what answers use, `settings`
 * what the panel shows. Edits stay until they are saved or cancelled, also
 * when the app is loaded again in the meantime.
 */
export function useExploreSettings(appId: string) {
  const {
    dialog,
    settings: loaded,
    loading,
    error,
    saving,
    saveSettings,
  } = useChatSettings(appId || undefined)
  const draft = useSettingsDrafts((state) => state.drafts[appId])
  const setDraft = useSettingsDrafts((state) => state.setDraft)

  // What was just saved counts at once, before the app has been read again.
  const [submitted, setSubmitted] = useState<{
    over: ChatSettings
    settings: ChatSettings
  } | null>(null)
  const saved = submitted?.over === loaded ? submitted.settings : loaded

  const settings = useMemo(
    () => (draft ? rebaseEdits(draft.settings, draft.base, saved) : saved),
    [draft, saved],
  )
  const unsaved = Boolean(draft) && (loading || !sameContent(settings, saved))

  const change = (next: ChatSettings) =>
    setDraft(
      appId,
      sameContent(next, saved) ? null : { base: saved, settings: next },
    )

  const save = () =>
    saveSettings(settings, () => {
      setSubmitted({ over: loaded, settings })
      // Typing goes on while the request runs.
      const latest = useSettingsDrafts.getState().drafts[appId]
      if (!latest) return
      const same = sameContent(latest.settings, settings)
      setDraft(
        appId,
        same ? null : { base: settings, settings: latest.settings },
      )
    })

  return {
    saved,
    // The form displays false for a missing option. Keep the service's
    // distinction between an absent default and an explicit false.
    reasoning:
      submitted?.over === loaded
        ? submitted.settings.reasoning
        : dialog?.prompt_config?.reasoning,
    settings,
    unsaved,
    loading,
    saving,
    change,
    cancel: () => setDraft(appId, null),
    /** Missing while there is no app to save, or it could not be read. */
    save: appId && !error ? save : undefined,
  }
}

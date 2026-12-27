import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useSetAgent } from '@/hooks/use-agent-mutation'
import { agentQueryKeys } from '@/hooks/use-agent-query'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { inTurn, savedGraph } from '../draft'
import { useBuildDslData } from '../hooks/use-build-dsl'
import {
  normalizeWidgetSettings,
  widgetSettingsGlobalKey,
  type WidgetSettings,
} from './widget-settings'

export function useWidgetSettings(agentId: string, title: string) {
  const queryClient = useQueryClient()
  const { buildDslData, nameInTurn } = useBuildDslData()
  // Also while another save goes first.
  const [saving, setSaving] = useState(false)
  const { setAgent } = useSetAgent({
    showToast: false,
    errorFeedback: MutationErrorFeedback.Local,
  })

  const save = async (
    settings: WidgetSettings,
    edits: Partial<WidgetSettings>,
  ) => {
    const name = nameInTurn(agentId, title)
    await inTurn(async () => {
      // The options go out with the open canvas, which can be another one now.
      if (savedGraph.current?.id !== agentId)
        throw new Error('The canvas was closed')
      const dsl = buildDslData()
      // Read by now, where the editor had opened with an older copy.
      const latest = dsl.globals?.[widgetSettingsGlobalKey] as
        Partial<WidgetSettings> | undefined
      return setAgent({
        id: agentId,
        title: name(),
        dsl: {
          ...dsl,
          globals: {
            ...dsl.globals,
            [widgetSettingsGlobalKey]: normalizeWidgetSettings({
              ...settings,
              ...latest,
              ...edits,
            }),
          },
        },
      })
    })
    // PUT returns a success boolean. Restore settings from the canonical GET,
    // rather than treating the mutation result as a complete Agent document.
    await queryClient.refetchQueries(
      {
        queryKey: agentQueryKeys.detail(agentId),
        exact: true,
      },
      { throwOnError: true },
    )
  }

  const saveWidgetSettings: typeof save = async (settings, edits) => {
    setSaving(true)
    try {
      await save(settings, edits)
    } finally {
      setSaving(false)
    }
  }

  return { saveWidgetSettings, savingWidgetSettings: saving }
}

import type { ComponentProps } from 'react'
import type { AgentFlow } from '@/types/agent'
import { ShareEmbedDialog } from './share-embed-dialog'
import { useWidgetSettings } from './use-widget-settings'
import { widgetSettingsGlobalKey } from './widget-settings'

type SharePanelProps = Omit<
  ComponentProps<typeof ShareEmbedDialog>,
  'initialWidgetSettings' | 'onSaveWidgetSettings' | 'savingWidgetSettings'
> & { globals?: AgentFlow['dsl']['globals'] }

/** The Share dialog on the embed settings saved with the agent. */
export function SharePanel({ globals, ...dialog }: SharePanelProps) {
  const { saveWidgetSettings, savingWidgetSettings } = useWidgetSettings(
    dialog.agentId,
    dialog.title,
  )
  return (
    <ShareEmbedDialog
      {...dialog}
      initialWidgetSettings={globals?.[widgetSettingsGlobalKey]}
      onSaveWidgetSettings={saveWidgetSettings}
      savingWidgetSettings={savingWidgetSettings}
    />
  )
}

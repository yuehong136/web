import { Plug } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  DocumentScopeList,
  type DocumentScopeListProps,
} from '@/components/chat/document-scope-list'
import { EntityAvatar } from '@/components/patterns/entity-avatar'
import { useDialogApps } from '@/hooks/use-dialog-apps'
import { useFetchMCPServers } from '@/hooks/use-mcp-request'
import type { DialogApp } from '@/types/api'
import type { MCPServer } from '@/types/mcp'

export interface HomeMentionsProps extends DocumentScopeListProps {
  selectedAppId: string | null
  selectedSkillIds: string[]
  onSelectApp: (app: DialogApp) => void
  onSelectSkill: (server: MCPServer) => void
}

/** What an @ can name on Home: a document of the chosen app, another app, or
 * a connector. Choosing what is chosen takes it back, as in the picker. */
export function HomeMentions({
  selectedAppId,
  selectedSkillIds,
  onSelectApp,
  onSelectSkill,
  ...list
}: HomeMentionsProps) {
  const { t } = useTranslation()
  const apps = useDialogApps()
  const connectors = useFetchMCPServers({ page_size: 100 })
  return (
    <DocumentScopeList
      {...list}
      mentions={{
        search: t('home.mentions.search'),
        groups: [
          {
            id: 'apps',
            heading: t('home.skillPanel.apps'),
            problem: apps.isError
              ? t('home.skillPanel.loadAppsFailed')
              : undefined,
            items: (apps.data ?? [])
              .filter((app) => app.status === '1')
              .map((app) => ({
                value: `app:${app.id}`,
                name: app.name,
                keywords: `${app.name} ${app.description ?? ''}`,
                icon: (
                  <EntityAvatar
                    name={app.name}
                    src={app.icon}
                    seed={app.id}
                    size="sm"
                  />
                ),
                isChosen: app.id === selectedAppId,
                choose: () => onSelectApp(app),
              })),
          },
          {
            id: 'connectors',
            heading: t('home.skillPanel.skills'),
            problem: connectors.isError
              ? t('home.skillPanel.loadFailed')
              : undefined,
            items: (connectors.data?.mcp_servers ?? []).map((server) => ({
              value: `connector:${server.id}`,
              name: server.name,
              keywords: `${server.name} ${server.description ?? ''} ${server.server_type}`,
              icon: (
                <EntityAvatar
                  name={server.name}
                  kind="mcp"
                  tone="kind"
                  icon={<Plug aria-hidden />}
                  size="sm"
                />
              ),
              isChosen: selectedSkillIds.includes(server.id),
              choose: () => onSelectSkill(server),
            })),
          },
        ],
      }}
    />
  )
}

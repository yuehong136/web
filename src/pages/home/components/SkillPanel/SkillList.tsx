import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Check, Plug } from 'lucide-react'
import { EntityAvatar } from '@/components/patterns/entity-avatar'
import { useFetchMCPServers } from '@/hooks/use-mcp-request'
import { MCP_PATH } from '@/pages/settings/settings-routes'
import type { MCPServer } from '@/types/mcp'
import { matchesChoice, PICKER_ITEM, PickerResults } from './picker-results'

interface SkillListProps {
  selectedSkillIds: string[]
  onSelectSkill: (server: MCPServer) => void
  searchTerm: string
}

/** Only the open connectors section fetches servers. Never render endpoint URLs or credentials. */
export function SkillList({
  selectedSkillIds,
  onSelectSkill,
  searchTerm,
}: SkillListProps) {
  const { t } = useTranslation()
  const { data, isLoading, isError, refetch } = useFetchMCPServers({
    page_size: 100,
  })
  const servers = (data?.mcp_servers ?? []).filter((server) =>
    matchesChoice(
      searchTerm,
      server.name,
      server.description,
      server.server_type,
    ),
  )

  return (
    <PickerResults
      label={t('home.skillPanel.skills')}
      loading={isLoading}
      error={isError}
      errorMessage={t('home.skillPanel.loadFailed')}
      onRetry={refetch}
      empty={
        searchTerm.trim() ? (
          t('home.skillPanel.noSkillMatch')
        ) : (
          <>
            <span>{t('home.skillPanel.noSkills')}</span>
            <Link
              to={MCP_PATH}
              className="rounded-radius-sm text-sm text-accent-fg underline-offset-2 focus-ring hover:underline"
            >
              {t('home.skillPanel.addInSettings')}
            </Link>
          </>
        )
      }
    >
      {servers.map((server) => {
        const selected = selectedSkillIds.includes(server.id)
        return (
          <li key={server.id}>
            <button
              type="button"
              data-picker-item=""
              aria-pressed={selected}
              onClick={() => onSelectSkill(server)}
              className={PICKER_ITEM}
            >
              <EntityAvatar
                name={server.name}
                kind="mcp"
                tone="kind"
                icon={<Plug aria-hidden />}
                size="md"
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">
                  {server.name}
                </span>
                <span className="block truncate text-xs text-fg-muted">
                  {server.description || server.server_type}
                </span>
              </span>
              <span className="size-icon-sm shrink-0">
                {selected && (
                  <Check aria-hidden className="size-icon-sm text-accent-fg" />
                )}
              </span>
            </button>
          </li>
        )
      })}
    </PickerResults>
  )
}

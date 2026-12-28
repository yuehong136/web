import lowerFirst from 'lodash/lowerFirst'
import { Check, Plus } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useFetchMCPServers } from '@/hooks/use-mcp-request'
import { Button } from '@/components/ui/button'
import { Command } from '@/components/ui/command'
import OperatorIcon from '../../operator-icon'
import { Operator } from '../../constant'
import { getOperatorDefinition } from '../../operators/registry'

const toolMenus = [
  {
    labelKey: 'flow.search',
    list: [
      Operator.KeenableSearch,
      Operator.QueritSearch,
      Operator.TavilySearch,
      Operator.TavilyExtract,
      Operator.Crawler,
      Operator.Google,
      Operator.DuckDuckGo,
      Operator.Wikipedia,
      Operator.SearXNG,
      Operator.YahooFinance,
      Operator.PubMed,
      Operator.BGPT,
      Operator.GoogleScholar,
      Operator.ArXiv,
      Operator.AkShare,
      Operator.QWeather,
    ],
  },
  {
    labelKey: 'flow.communication',
    list: [Operator.Email, Operator.DeepL],
  },
  {
    labelKey: 'flow.media',
    list: [Operator.ImageGeneration],
  },
  {
    labelKey: 'flow.developer',
    list: [Operator.GitHub, Operator.ExeSQL, Operator.Code, Operator.Retrieval],
  },
] as const

export function BuiltInToolCommand({
  selectedToolNames,
  onSelect,
}: {
  selectedToolNames: Set<string>
  onSelect: (operator: Operator) => void
}) {
  const { t } = useTranslation()

  const groups = toolMenus.map((group) => ({
    id: group.labelKey,
    heading: t(group.labelKey),
    items: group.list.map((operator) => ({
      value: operator,
      name: t(
        `flow.${lowerFirst(operator)}`,
        getOperatorDefinition(operator)?.defaultName || operator,
      ),
    })),
  }))

  return (
    <Command
      input={{ placeholder: t('flow.typeCommandORsearch') }}
      groups={groups}
      searchText={(item) => item.value + ' ' + item.name}
      empty={t('flow.noResultsFound')}
      multiple
      isSelected={(item) =>
        item.value !== Operator.Retrieval && selectedToolNames.has(item.value)
      }
      onSelect={(item) => onSelect(item.value)}
    >
      {(item) => (
        <>
          <OperatorIcon name={item.value} />
          <span className="min-w-0 flex-1 truncate">{item.name}</span>
          {item.value === Operator.Retrieval ? (
            <Plus aria-hidden className="size-icon-sm" />
          ) : (
            selectedToolNames.has(item.value) && (
              <Check aria-hidden className="size-icon-sm text-accent-fg" />
            )
          )}
        </>
      )}
    </Command>
  )
}

export function McpToolCommand({
  selectedMcpIdList,
  onChange,
}: {
  selectedMcpIdList: string[]
  onChange: (ids: string[]) => void
}) {
  const { t } = useTranslation()
  const { data, isLoading, isError, refetch } = useFetchMCPServers({
    page_size: 200,
  })
  const selectedMcpIds = useMemo(
    () => new Set(selectedMcpIdList),
    [selectedMcpIdList],
  )

  const servers = (data?.mcp_servers ?? []).map((server) => ({
    value: server.id,
    name: server.name,
    description: server.description,
  }))

  return (
    <Command
      input={{ placeholder: t('flow.typeCommandORsearch') }}
      groups={[{ id: 'mcp', items: servers }]}
      searchText={(item) => [item.name, item.description].join(' ')}
      empty={
        isLoading ? (
          t('common.loading')
        ) : isError ? (
          <Button type="button" variant="ghost" onClick={() => void refetch()}>
            {t('common.retry')}
          </Button>
        ) : (
          t('flow.noResultsFound')
        )
      }
      multiple
      isSelected={(item) => selectedMcpIds.has(item.value)}
      onSelect={({ value }) =>
        onChange(
          selectedMcpIds.has(value)
            ? selectedMcpIdList.filter((id) => id !== value)
            : [...selectedMcpIdList, value],
        )
      }
    >
      {(item) => (
        <>
          <span className="min-w-0 flex-1">
            <span className="block truncate">{item.name}</span>
            {item.description && (
              <span className="block truncate text-xs text-fg-muted">
                {item.description}
              </span>
            )}
          </span>
          {selectedMcpIds.has(item.value) && (
            <Check aria-hidden className="size-icon-sm text-accent-fg" />
          )}
        </>
      )}
    </Command>
  )
}

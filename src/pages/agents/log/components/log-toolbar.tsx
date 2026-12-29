import { useTranslation } from 'react-i18next'
import { FilterBar } from '@/components/patterns'
import type { AgentFlow } from '@/types/agent'
import {
  AgentLogStatus,
  type AgentLogParamPatch,
  type AgentLogParams,
} from '../types'
import { CanvasSelector } from './canvas-selector'

interface LogToolbarProps {
  showFilters: boolean
  agent?: AgentFlow
  params: AgentLogParams
  onChange: (patch: AgentLogParamPatch) => void
}

const STATUSES = [
  AgentLogStatus.OK,
  AgentLogStatus.ERR,
  AgentLogStatus.RUN,
  AgentLogStatus.WARN,
]
/** Agent picker, then the session search and status chip once one is chosen. */
export function LogToolbar({
  agent,
  params,
  onChange,
  showFilters,
}: LogToolbarProps) {
  const { t } = useTranslation()
  const chosen = Boolean(params.canvas)
  return (
    <FilterBar
      leading={
        <CanvasSelector
          selectedAgent={agent}
          selectedCanvasId={params.canvas}
          onSelect={(canvas) => onChange({ canvas, page: 1 })}
        />
      }
      search={
        chosen
          ? {
              value: params.keywords || '',
              onChange: (keywords) => onChange({ keywords }),
              placeholder: t('agents.runLogs.searchPlaceholder'),
            }
          : undefined
      }
      filters={
        !chosen || !showFilters
          ? []
          : [
              {
                key: 'status',
                label: t('agents.runLogs.status'),
                selection: 'single',
                value:
                  params.status === AgentLogStatus.ALL ? [] : [params.status],
                options: STATUSES.map((status) => ({
                  value: status,
                  label: t(`agents.runLogs.statuses.${status}`),
                })),
              },
            ]
      }
      onFilterChange={(_key, value) =>
        onChange({
          status:
            (value[0] as AgentLogStatus | undefined) ?? AgentLogStatus.ALL,
        })
      }
      onClearFilters={() =>
        onChange({
          status: AgentLogStatus.ALL,
          source: undefined,
          from: undefined,
          to: undefined,
          user: undefined,
          page: 1,
        })
      }
    />
  )
}

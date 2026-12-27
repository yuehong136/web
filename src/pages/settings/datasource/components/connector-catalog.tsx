import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { DataSourceGroups } from '../constants'
import {
  DataSourceKey,
  type IDataSourceInfo,
  type IDataSourceInfoMap,
} from '../types'
import { matchesConnector } from './connector-aliases'
import { ConnectorLogo } from './connector-logo'

type GroupKey = keyof typeof DataSourceGroups

const GROUP_ORDER: GroupKey[] = [
  'storage',
  'collaboration',
  'codeRepository',
  'database',
  'communication',
]

/** Connector types by group; types missing from every group join the last. */
export function groupConnectorTypes(): {
  key: GroupKey
  ids: DataSourceKey[]
}[] {
  const grouped = new Set<DataSourceKey>(Object.values(DataSourceGroups).flat())
  const rest = Object.values(DataSourceKey).filter((id) => !grouped.has(id))
  return GROUP_ORDER.map((key, index) => ({
    key,
    ids: [
      ...DataSourceGroups[key],
      ...(index === GROUP_ORDER.length - 1 ? rest : []),
    ],
  }))
}

function ConnectorTile({
  source,
  connections,
  onAdd,
}: {
  source: IDataSourceInfo
  connections: number
  onAdd: () => void
}) {
  const { t } = useTranslation()
  const descriptionId = useId()
  const usedId = useId()
  return (
    <li className="min-w-0">
      <button
        type="button"
        aria-label={t('datasource.addNamed', { name: source.name })}
        aria-describedby={`${connections ? usedId : ''} ${descriptionId}`.trim()}
        onClick={onAdd}
        className="group flex h-full w-full min-w-0 items-center gap-space-sm rounded-radius-lg border border-line-subtle bg-surface p-space-sm text-left outline-hidden transition-[border-color,box-shadow,transform] duration-(--motion-fast) hover:border-line-strong hover:shadow-elevation-medium focus-visible:ring-2 focus-visible:ring-line-focus motion-safe:hover:-translate-y-px"
      >
        <ConnectorLogo icon={source.icon} size="lg" />
        <span className="flex min-w-0 flex-1 flex-col gap-space-2xs">
          <span className="flex min-w-0 items-center gap-space-xs text-sm font-medium text-fg">
            <span className="truncate">{source.name}</span>
            {connections ? (
              <span
                id={usedId}
                className="shrink-0 text-xs font-normal text-success-fg"
              >
                {t('datasource.catalog.inUse', { count: connections })}
              </span>
            ) : null}
          </span>
          <span
            id={descriptionId}
            className="line-clamp-2 text-xs text-fg-subtle"
          >
            {source.description}
          </span>
        </span>
        <Plus
          aria-hidden="true"
          className="size-icon-sm shrink-0 text-fg-subtle transition-colors group-hover:text-fg"
        />
      </button>
    </li>
  )
}

/**
 * Every connector type that can be added, grouped by what it connects to and
 * found by any name people know it by. A tile opens the add dialog for its
 * type and says how many sources use it already.
 */
export function ConnectorCatalog({
  info,
  connections = {},
  onAdd,
}: {
  info: IDataSourceInfoMap
  /** Connected sources by type. */
  connections?: Partial<Record<DataSourceKey, number>>
  onAdd: (source: IDataSourceInfo) => void
}) {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')
  // Follows the field, except while an input method is still composing.
  const [term, setTerm] = useState('')
  const query = term.trim()
  const groups = groupConnectorTypes()
    .map(({ key, ids }) => ({
      key,
      items: ids
        .filter((id) => info[id])
        .map((id) => ({ id, ...info[id] }))
        .filter((source) => !query || matchesConnector(query, source)),
    }))
    .filter(({ items }) => items.length > 0)
  const found = groups.reduce((sum, { items }) => sum + items.length, 0)
  const restApi = info[DataSourceKey.REST_API]
  const clear = () => {
    setSearch('')
    setTerm('')
  }

  return (
    <div className="flex flex-col gap-space-lg">
      <div className="w-full sm:w-72">
        <Input
          type="search"
          aria-label={t('datasource.catalog.search')}
          placeholder={t('datasource.catalog.search')}
          value={search}
          onChange={(event) => {
            setSearch(event.target.value)
            if (!(event.nativeEvent as InputEvent).isComposing)
              setTerm(event.target.value)
          }}
          onCompositionEnd={(event) => setTerm(event.currentTarget.value)}
          leftIcon={<Search className="size-icon-sm" aria-hidden="true" />}
        />
        <p role="status" className="sr-only">
          {query ? t('datasource.catalog.found', { count: found }) : null}
        </p>
      </div>
      {groups.length === 0 ? (
        <div className="flex flex-col items-start gap-space-base rounded-radius-lg border border-dashed border-line p-space-lg">
          <div className="text-sm">
            <p className="font-medium wrap-anywhere text-fg">
              {t('datasource.catalog.noMatch', { query })}
            </p>
            <p className="mt-space-2xs text-fg-muted">
              {t('datasource.catalog.noMatchHint')}
            </p>
          </div>
          <div className="flex flex-wrap gap-space-sm">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onAdd({ id: DataSourceKey.REST_API, ...restApi })}
            >
              {t('datasource.addNamed', { name: restApi.name })}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={clear}>
              {t('datasource.catalog.clear')}
            </Button>
          </div>
        </div>
      ) : null}
      {groups.map(({ key, items }) => {
        const label = t(`datasource.groups.${key}`)
        return (
          <div key={key} className="flex flex-col gap-space-sm">
            <h4 className="text-xs font-medium text-fg-subtle">
              {label}
              <span className="ms-space-xs tabular-nums">{items.length}</span>
            </h4>
            <ul
              aria-label={label}
              data-connector-group={key}
              className="grid grid-cols-[repeat(auto-fill,minmax(min(15rem,100%),1fr))] gap-space-sm"
            >
              {items.map((source) => (
                <ConnectorTile
                  key={source.id}
                  source={source}
                  connections={connections[source.id] ?? 0}
                  onAdd={() => onAdd(source)}
                />
              ))}
            </ul>
          </div>
        )
      })}
    </div>
  )
}

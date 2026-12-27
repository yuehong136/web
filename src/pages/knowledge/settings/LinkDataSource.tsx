'use client'

import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Database,
  Link,
  Loader2,
  MoreHorizontal,
  RefreshCw,
  SlidersHorizontal,
  Unlink,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  ActionMenu,
  ActionMenuContent,
  ActionMenuItem,
  ActionMenuSeparator,
  ActionMenuTrigger,
} from '@/components/ui/action-menu'
import { Button } from '@/components/ui/button'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Switch } from '@/components/ui/switch'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  useListDataSource,
  useDataSourceByKb,
  useLinkDataSource,
  useDataSourceRebuild,
} from '@/hooks/use-datasource-request'
import { useDataSourceInfo } from '@/pages/settings/datasource/constants'
import {
  type IConnector,
  DataSourceKey,
} from '@/pages/settings/datasource/types'

/** The logo and name of a kind of source, also of one this app does not know. */
function useSourceKind() {
  const { dataSourceInfo } = useDataSourceInfo()
  return (source: string) =>
    dataSourceInfo[source as DataSourceKey] || {
      icon: <Database className="size-icon text-fg-subtle" />,
      name: source,
    }
}

interface LinkedSourceProps {
  item: IConnector
  autoParse: boolean
  onUnbind: () => void
  onAutoParse: (autoParse: boolean) => void
  onRebuild: () => void
  onSettings: () => void
}

function LinkedSource({
  item,
  autoParse,
  onUnbind,
  onAutoParse,
  onRebuild,
  onSettings,
}: LinkedSourceProps) {
  const { t } = useTranslation()
  const { icon, name } = useSourceKind()(item.source)

  return (
    <li className="flex min-h-[var(--control-height-lg)] items-center gap-space-sm py-space-xs">
      <span
        aria-hidden="true"
        className="flex size-6 shrink-0 items-center justify-center"
      >
        {icon}
      </span>
      <div className="min-w-0 flex-1 text-sm">
        <p className="truncate font-medium text-fg">{item.name}</p>
        <p className="truncate text-xs text-fg-subtle">{name}</p>
      </div>
      <label className="flex shrink-0 items-center gap-space-sm text-xs text-fg-muted">
        <span aria-hidden="true">{t('datasource.autoParse')}</span>
        <Switch
          aria-label={t('knowledge.uploads.actionFor', {
            action: t('datasource.autoParse'),
            name: item.name,
          })}
          checked={autoParse}
          onCheckedChange={onAutoParse}
        />
      </label>
      <ActionMenu>
        <ActionMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t('knowledge.list.rowActions.more', {
              name: item.name,
            })}
          >
            <MoreHorizontal aria-hidden="true" />
          </Button>
        </ActionMenuTrigger>
        <ActionMenuContent align="end">
          <ActionMenuItem onSelect={onRebuild}>
            <RefreshCw aria-hidden="true" className="size-icon-sm" />
            {t('datasource.rebuild')}
          </ActionMenuItem>
          <ActionMenuItem onSelect={onSettings}>
            <SlidersHorizontal aria-hidden="true" className="size-icon-sm" />
            {t('common.settings')}
          </ActionMenuItem>
          <ActionMenuSeparator />
          <ActionMenuItem danger onSelect={onUnbind}>
            <Unlink aria-hidden="true" className="size-icon-sm" />
            {t('datasource.unbind')}
          </ActionMenuItem>
        </ActionMenuContent>
      </ActionMenu>
    </li>
  )
}

// 数据源选择对话框
interface LinkDataSourceModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  linkedIds: string[]
  onLink: (connectorId: string) => void
  isLinking: boolean
}

function LinkDataSourceModal({
  open,
  onOpenChange,
  linkedIds,
  onLink,
  isLinking,
}: LinkDataSourceModalProps) {
  const { t } = useTranslation()
  const { list, isFetching } = useListDataSource()
  const sourceKind = useSourceKind()
  const [selected, setSelected] = useState<string | null>(null)

  // 过滤掉已链接的数据源
  const availableSources = list.filter(
    (source) => !linkedIds.includes(source.id),
  )

  const handleSubmit = () => {
    if (selected) {
      onLink(selected)
      setSelected(null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>{t('datasource.linkDataSource')}</DialogTitle>
          <DialogDescription>
            {t('datasource.linkDataSourceDescription')}
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-80 overflow-y-auto px-space-lg py-space-md">
          {isFetching ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-fg-subtle" />
            </div>
          ) : availableSources.length > 0 ? (
            <RadioGroup
              aria-label={t('datasource.dataSources')}
              value={selected ?? ''}
              onValueChange={setSelected}
            >
              {availableSources.map((source) => {
                const { icon, name } = sourceKind(source.source)
                return (
                  <label
                    key={source.id}
                    className="flex cursor-pointer items-center gap-space-base rounded-radius-lg border border-line px-space-md py-space-base transition-colors hover:bg-fill-hover has-data-checked:border-accent-solid has-data-checked:bg-accent-soft"
                  >
                    <span
                      aria-hidden="true"
                      className="flex size-9 shrink-0 items-center justify-center rounded-radius-md bg-sunken"
                    >
                      {icon}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-fg">
                        {source.name}
                      </span>
                      <span className="block text-xs text-fg-subtle">
                        {name}
                      </span>
                    </span>
                    <RadioGroupItem
                      value={source.id}
                      aria-label={source.name}
                    />
                  </label>
                )
              })}
            </RadioGroup>
          ) : (
            <div className="py-space-2xl text-center">
              <Database
                className="mx-auto mb-space-base size-icon-xl text-fg-subtle"
                aria-hidden="true"
              />
              <p className="text-sm font-medium text-fg-muted">
                {t('datasource.noAvailableSources')}
              </p>
              <p className="mt-1 text-xs text-fg-subtle">
                {t('datasource.configureSourcesFirst')}
              </p>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={!selected || isLinking}
            className="gap-1.5"
          >
            {isLinking ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Link className="h-4 w-4" />
            )}
            {t('datasource.confirmLink')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// 主组件
export function LinkDataSource({ kbId }: { kbId: string }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [openLinkModal, setOpenLinkModal] = useState(false)

  // 获取已链接的数据源
  const { dataSources, isFetching } = useDataSourceByKb(kbId)
  const { link, unlink, updateAutoParse, savingAutoParse, isLinking } =
    useLinkDataSource(kbId)
  const { handleRebuild } = useDataSourceRebuild()

  // The list says whether each one parses what it brings in.
  const linkedSources: IConnector[] = dataSources.map((source) => ({
    auto_parse: '0',
    ...source,
  }))

  const handleLink = (connectorId: string) => {
    link({ connectorId, autoParse: false })
    setOpenLinkModal(false)
  }

  const handleUnbind = (connectorId: string) => {
    unlink(connectorId)
  }

  const handleAutoParse = (connectorId: string, autoParse: boolean) => {
    updateAutoParse({ connectorId, autoParse })
  }

  const handleSettings = (connectorId: string) => {
    navigate(`/settings/datasource-detail?id=${connectorId}`)
  }

  return (
    <div className="space-y-space-xs">
      <div className="flex items-start justify-between gap-space-md">
        <div className="space-y-space-2xs">
          <h3 className="text-sm font-medium text-fg">
            {t('datasource.dataSources')}
          </h3>
          <p className="text-xs leading-relaxed text-fg-subtle">
            {t(
              linkedSources.length
                ? 'datasource.manageLinkedSources'
                : 'datasource.linkSourcesTip',
            )}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setOpenLinkModal(true)}
        >
          <Link aria-hidden="true" />
          {t('datasource.linkDataSource')}
        </Button>
      </div>

      {linkedSources.length > 0 ? (
        <ul className="divide-y divide-line-subtle">
          {linkedSources.map((item) => (
            <LinkedSource
              key={item.id}
              item={item}
              autoParse={
                savingAutoParse?.connectorId === item.id
                  ? savingAutoParse.autoParse
                  : item.auto_parse === '1'
              }
              onUnbind={() => handleUnbind(item.id)}
              onAutoParse={(autoParse) => handleAutoParse(item.id, autoParse)}
              onRebuild={() => handleRebuild(item.id)}
              onSettings={() => handleSettings(item.id)}
            />
          ))}
        </ul>
      ) : isFetching ? (
        <Loader2
          aria-hidden="true"
          className="size-icon animate-spin text-fg-subtle motion-reduce:animate-none"
        />
      ) : null}

      {/* 链接数据源对话框 */}
      <LinkDataSourceModal
        open={openLinkModal}
        onOpenChange={setOpenLinkModal}
        linkedIds={linkedSources.map((s) => s.id)}
        onLink={handleLink}
        isLinking={isLinking}
      />
    </div>
  )
}

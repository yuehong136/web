import { useEffect, useState, useMemo, type FC } from 'react'
import { useTranslation } from 'react-i18next'
import { Search, Plus, ExternalLink } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { useFetchFactories, useFetchMyLLMs } from '@/hooks/use-llm-request'
import { ProviderLogo } from '@/components/patterns/provider-logo'
import { SettingRow, SettingSection } from '@/components/patterns/setting-row'
import { providerLinks } from '../constants'
import { cn } from '@/lib/utils'
import {
  ModelCapabilities,
  ModelCapability,
} from '@/components/models/model-capabilities'

import {
  availableModelFilters,
  sortProviderTags,
} from './available-model-filters'
import {
  PROVIDER_CATEGORIES,
  providerCategory,
  type ProviderCategory,
} from './provider-categories'

function ProviderWebsite({
  name,
  className,
}: {
  name: string
  className?: string
}) {
  const { t } = useTranslation()
  const { website } = providerLinks(name)
  if (!website) return null
  const title = t('settings.models.workspace.website', { name })
  return (
    <Button asChild variant="ghost" size="icon-sm" className={className}>
      <a
        href={website}
        target="_blank"
        rel="noreferrer noopener"
        title={title}
        aria-label={title}
      >
        <ExternalLink aria-hidden className="size-icon-sm" />
      </a>
    </Button>
  )
}

const PROVIDER_SEARCH_ID = 'model-provider-search'

interface AvailableModelsProps {
  handleAddModel: (factoryName: string) => void
  /** Each increment focuses the search box ("Connect provider", "Browse all"). */
  focusSearchRequest?: number
  /**
   * `grid` shows logo cards grouped by kind of vendor, for the catalog
   * dialog; `list` (default) is one row per provider.
   */
  layout?: 'list' | 'grid'
}

export const AvailableModels: FC<AvailableModelsProps> = ({
  handleAddModel,
  focusSearchRequest = 0,
  layout = 'list',
}) => {
  const { t } = useTranslation()
  useEffect(() => {
    if (focusSearchRequest) document.getElementById(PROVIDER_SEARCH_ID)?.focus()
  }, [focusSearchRequest])
  const { factories } = useFetchFactories()
  const { myLLMs } = useFetchMyLLMs()
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedTags, setSelectedTags] = useState<string[]>([])
  const recommendation = (name: string) =>
    name === 'aimlapi.com' && (
      <span className="inline-flex items-center text-xs font-medium text-accent-fg">
        {t('settings.models.aimlapi.recommended')}
      </span>
    )
  const [category, setCategory] = useState<ProviderCategory | null>(null)

  const {
    allTags,
    searched,
    filtered: filteredModels,
    counts,
  } = useMemo(
    () =>
      availableModelFilters(
        factories,
        Object.keys(myLLMs),
        searchTerm,
        selectedTags,
      ),
    [factories, myLLMs, searchTerm, selectedTags],
  )

  // Kinds of vendor that have at least one match, in catalog order.
  const categories = PROVIDER_CATEGORIES.map((item) => ({
    item,
    count: filteredModels.filter(
      (factory) => providerCategory(factory.name) === item,
    ).length,
  })).filter(({ count }) => count > 0)
  const activeCategory =
    layout === 'grid' && categories.some(({ item }) => item === category)
      ? category
      : null
  const shownModels = activeCategory
    ? filteredModels.filter(
        (factory) => providerCategory(factory.name) === activeCategory,
      )
    : filteredModels

  const handleTagClick = (tag: string) => {
    setSelectedTags((current) =>
      current.includes(tag)
        ? current.filter((item) => item !== tag)
        : [...current, tag],
    )
  }

  const chip = (pressed: boolean) =>
    cn(
      'inline-flex min-h-[var(--control-height-sm)] items-center gap-space-xs rounded-radius-sm border px-space-sm text-xs outline-hidden transition-colors focus-visible:ring-2 focus-visible:ring-line-focus',
      pressed
        ? 'border-line-strong bg-accent-soft text-fg'
        : 'border-line text-fg-muted hover:bg-fill-hover',
    )

  return (
    <SettingSection
      title={t('settings.models.available')}
      description={t('settings.models.filterCapabilitiesHint')}
    >
      <div className="flex flex-col gap-space-sm pb-space-sm">
        <Input
          id={PROVIDER_SEARCH_ID}
          type="search"
          inputSize="sm"
          className="sm:w-64"
          aria-label={t('settings.models.searchProviders')}
          placeholder={t('common.search')}
          value={searchTerm}
          onChange={(event) => setSearchTerm(event.target.value)}
          leftIcon={<Search aria-hidden className="size-icon-sm" />}
        />
        <fieldset
          aria-label={t('settings.models.filterCapabilities')}
          className="flex flex-wrap gap-space-xs"
        >
          <button
            type="button"
            aria-pressed={selectedTags.length === 0}
            onClick={() => setSelectedTags([])}
            className={chip(selectedTags.length === 0)}
          >
            {t('settings.models.allProviders')}{' '}
            <span className="text-fg-subtle tabular-nums">
              {searched.length}
            </span>
          </button>
          {allTags.map((tag) => (
            <button
              key={tag}
              type="button"
              aria-pressed={selectedTags.includes(tag)}
              onClick={() => handleTagClick(tag)}
              className={chip(selectedTags.includes(tag))}
            >
              <ModelCapability type={tag} />{' '}
              <span className="text-fg-subtle tabular-nums">
                {counts.get(tag) ?? 0}
              </span>
            </button>
          ))}
        </fieldset>
      </div>
      {layout === 'grid' && categories.length > 1 ? (
        <fieldset
          aria-label={t('settings.models.catalog.categories.label')}
          className="flex flex-wrap gap-space-xs pb-space-sm"
        >
          <button
            type="button"
            aria-pressed={activeCategory === null}
            onClick={() => setCategory(null)}
            className={chip(activeCategory === null)}
          >
            {t('settings.models.allProviders')}
          </button>
          {categories.map(({ item, count }) => (
            <button
              key={item}
              type="button"
              aria-pressed={activeCategory === item}
              onClick={() => setCategory(activeCategory === item ? null : item)}
              className={chip(activeCategory === item)}
            >
              {t('settings.models.catalog.categories.' + item)}{' '}
              <span className="text-fg-subtle tabular-nums">{count}</span>
            </button>
          ))}
        </fieldset>
      ) : null}
      {shownModels.length === 0 ? (
        <p className="border-t border-line-subtle py-space-lg text-center text-sm text-fg-subtle">
          {t('common.noResults')}
        </p>
      ) : layout === 'grid' ? (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(14rem,100%),1fr))] gap-space-sm">
          {shownModels.map((factory) => (
            <li key={factory.id} className="relative min-w-0">
              <button
                type="button"
                aria-label={t('settings.models.connectNamed', {
                  name: factory.name,
                })}
                onClick={() => handleAddModel(factory.name)}
                className="flex h-full w-full min-w-0 flex-col gap-space-sm rounded-radius-xl border border-line-subtle bg-raised p-space-sm text-left outline-hidden transition-[border-color,box-shadow] duration-(--motion-fast) hover:border-line-strong hover:shadow-elevation-low focus-visible:ring-2 focus-visible:ring-line-focus"
              >
                <span className="flex w-full min-w-0 items-center gap-space-sm pr-8">
                  <ProviderLogo provider={factory.name} size="lg" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-medium text-fg">
                      {factory.name}
                    </span>
                    <span className="truncate text-xs text-fg-subtle">
                      {t(
                        'settings.models.catalog.categories.' +
                          providerCategory(factory.name),
                      )}
                    </span>
                  </span>
                </span>
                {recommendation(factory.name)}
                <ModelCapabilities types={sortProviderTags(factory.tags)} />
              </button>
              <ProviderWebsite
                name={factory.name}
                className="absolute top-space-xs right-space-xs"
              />
            </li>
          ))}
        </ul>
      ) : (
        shownModels.map((factory) => (
          <SettingRow
            key={factory.id}
            leading={<ProviderLogo provider={factory.name} size="md" />}
            label={
              <>
                <span className="flex min-w-0 flex-wrap items-center gap-x-space-xs">
                  <span className="truncate">{factory.name}</span>
                  {recommendation(factory.name)}
                </span>
                <ModelCapabilities
                  types={sortProviderTags(factory.tags)}
                  className="mt-space-2xs font-normal"
                />
              </>
            }
          >
            <ProviderWebsite name={factory.name} />
            <Button
              variant="outline"
              size="sm"
              aria-label={t('settings.models.addProviderNamed', {
                name: factory.name,
              })}
              leftIcon={<Plus aria-hidden className="size-icon-sm" />}
              onClick={() => handleAddModel(factory.name)}
            >
              {t('common.add')}
            </Button>
          </SettingRow>
        ))
      )}
    </SettingSection>
  )
}

import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { LayoutTemplate, ListOrdered, Plus, Search } from 'lucide-react'
import { CollectionTemplate } from '@/components/page-templates'
import {
  PageEmptyState,
  PageErrorState,
  ResourceCard,
  ResourceGrid,
} from '@/components/patterns'
import { FilterSearch } from '@/components/patterns/filter-bar'
import { Button } from '@/components/ui/button'
import { useFetchAgentTemplates } from '@/hooks/use-agent-request'
import { useSearchDraft } from '@/hooks/use-search-draft'
import { countFlowNodes, resolveLocalizedText } from '@/lib/agent'
import { whenSettled } from '@/lib/idle'
import type { AgentTemplate } from '@/types/agent'
import { TemplateSkeleton } from './components/agent-skeleton'
import { TemplateCategorySidebar } from './components/template-category-sidebar'
import { TemplateCategoryStrip } from './components/template-category-strip'
import {
  ALL_CATEGORY_KEY,
  RECOMMENDED_KEY,
  categoryLabelKey,
  getCategory,
  normalizeCategoryKey,
  templateCategoryKeys,
} from './components/template-category-config'
import {
  TemplateCreateDialog,
  warmTemplates,
} from './components/template-create-dialog'
import {
  TemplateCategoryMark,
  TemplateTile,
  templateEntityKind,
} from './components/template-tile'

function TemplateSection({
  title,
  templates,
  onSelect,
}: {
  title: string
  templates: AgentTemplate[]
  onSelect: (template: AgentTemplate) => void
}) {
  const { t, i18n } = useTranslation()
  return (
    <section
      aria-label={title}
      onPointerEnter={warmTemplates}
      onFocus={warmTemplates}
    >
      <h2 className="flex items-baseline gap-space-sm px-space-md pt-space-md text-sm font-semibold text-fg">
        {title}
        <span className="text-xs font-normal text-fg-subtle tabular-nums">
          {t('agents.templatesPage.count', { count: templates.length })}
        </span>
      </h2>
      <ResourceGrid label={title}>
        {templates.map((template) => (
          <ResourceCard
            key={template.id}
            name={resolveLocalizedText(
              template.title,
              t('agents.unnamedTemplate'),
              i18n.language,
            )}
            description={resolveLocalizedText(
              template.description,
              t('agents.templateDescriptionFallback'),
              i18n.language,
            )}
            leading={<TemplateTile template={template} />}
            eyebrow={t(
              templateEntityKind(template) === 'workflow'
                ? 'agents.kindPipeline'
                : 'agents.kindAgent',
            )}
            chips={
              <TemplateCategoryMark
                template={template}
                label={t(
                  categoryLabelKey(normalizeCategoryKey(template.canvas_type)),
                )}
              />
            }
            onOpen={() => onSelect(template)}
            meta={
              <span className="inline-flex items-center gap-space-xs">
                <ListOrdered
                  className="size-icon-xs shrink-0"
                  aria-hidden="true"
                />
                {t('agents.templatesPage.preview.steps', {
                  count: countFlowNodes(template),
                })}
              </span>
            }
          />
        ))}
      </ResourceGrid>
    </section>
  )
}

export default function AgentTemplatesPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const templatesQuery = useFetchAgentTemplates()
  const templates = templatesQuery.data
  // Being fetched again is no reason to take away what is on the page.
  const isLoading = templatesQuery.isLoading && !templates.length
  const [selectedTemplate, setSelectedTemplate] =
    useState<AgentTemplate | null>(null)

  // The address holds the search and the category, as for the agents.
  const [searchParams, setSearchParams] = useSearchParams()
  const keyword = (searchParams.get('q') ?? '').trim()
  const category = searchParams.get('category') ?? ''
  const selectedKey =
    getCategory(category).key === category ? category : ALL_CATEGORY_KEY
  const show = ({ q = keyword, category = selectedKey }, replace = false) => {
    const next = new URLSearchParams(searchParams)
    if (q) next.set('q', q)
    else next.delete('q')
    if (category === ALL_CATEGORY_KEY) next.delete('category')
    else next.set('category', category)
    setSearchParams(next, { replace, preventScrollReset: true })
  }
  const search = useSearchDraft(keyword, (q) => show({ q }, true))
  const showCategory = (category: string) => {
    if (category !== selectedKey) show({ category })
  }

  useEffect(() => whenSettled(warmTemplates), [])

  const matching = useMemo(() => {
    const term = keyword.toLowerCase()
    return templates.filter((template) =>
      `${resolveLocalizedText(template.title, '', i18n.language)} ${resolveLocalizedText(template.description, '', i18n.language)}`
        .toLowerCase()
        .includes(term),
    )
  }, [templates, keyword, i18n.language])
  // How many a category has of what is searched for.
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const template of templates)
      for (const key of templateCategoryKeys(template)) counts[key] = 0
    for (const template of matching)
      for (const key of templateCategoryKeys(template)) counts[key] += 1
    counts[ALL_CATEGORY_KEY] = matching.length
    return counts
  }, [templates, matching])

  const isRecommended = (template: AgentTemplate) =>
    templateCategoryKeys(template).has(RECOMMENDED_KEY)
  const showAll = selectedKey === ALL_CATEGORY_KEY
  const visible = showAll
    ? matching
    : matching.filter((template) =>
        templateCategoryKeys(template).has(selectedKey),
      )
  const visibleRecommended = showAll ? visible.filter(isRecommended) : []
  const mainTemplates = showAll
    ? visible.filter((template) => !isRecommended(template))
    : visible
  const filtered = keyword !== '' || !showAll

  const state = templatesQuery.isError
    ? 'error'
    : isLoading
      ? 'loading'
      : visible.length
        ? 'content'
        : 'empty'

  return (
    <>
      <div className="flex h-full min-h-0">
        <TemplateCategorySidebar
          value={selectedKey}
          onChange={showCategory}
          counts={categoryCounts}
        />
        <div className="min-w-0 flex-1">
          <CollectionTemplate
            title={t('agents.templates')}
            crumbs={[{ label: t('agents.center'), to: '/agents' }]}
            count={isLoading ? undefined : visible.length}
            countLabel={t('agents.templatesPage.results', {
              count: visible.length,
            })}
            filterBar={
              <>
                <div className="w-full sm:w-72">
                  <FilterSearch
                    value={search.text}
                    onChange={search.setText}
                    onComposingChange={search.setComposing}
                    placeholder={t('agents.templatesPage.searchPlaceholder')}
                  />
                </div>
                <TemplateCategoryStrip
                  value={selectedKey}
                  onChange={showCategory}
                  counts={categoryCounts}
                />
              </>
            }
            state={state}
            loadingState={
              <TemplateSkeleton
                label={t('agents.templatesPage.loadingTitle')}
              />
            }
            errorState={
              <PageErrorState
                title={t('agents.templatesPage.loadFailedTitle')}
                description={t('agents.templatesPage.loadFailedDescription')}
                retryLabel={t('common.retry')}
                onRetry={() => {
                  void templatesQuery.refetch()
                }}
              />
            }
            emptyState={
              filtered ? (
                <PageEmptyState
                  icon={<Search className="size-icon-lg" />}
                  title={t('agents.noMatchTitle')}
                  description={t('agents.noMatchDescription')}
                  action={
                    <Button
                      variant="outline"
                      onClick={() => {
                        search.reset()
                        show({ q: '', category: ALL_CATEGORY_KEY })
                      }}
                    >
                      {t('agents.resetFilters')}
                    </Button>
                  }
                />
              ) : (
                <PageEmptyState
                  icon={<LayoutTemplate className="size-icon-lg" />}
                  title={t('agents.templatesPage.emptyTitle')}
                  description={t('agents.templatesPage.emptyDescription')}
                  action={
                    <Button onClick={() => navigate('/agents?create=1')}>
                      <Plus className="size-icon-sm" aria-hidden="true" />
                      {t('agents.templatesPage.createBlank')}
                    </Button>
                  }
                />
              )
            }
          >
            {visibleRecommended.length ? (
              <TemplateSection
                title={t('agents.templatesPage.featured')}
                templates={visibleRecommended}
                onSelect={setSelectedTemplate}
              />
            ) : null}
            {mainTemplates.length ? (
              <TemplateSection
                title={t(
                  showAll
                    ? 'agents.templatesPage.all'
                    : categoryLabelKey(selectedKey),
                )}
                templates={mainTemplates}
                onSelect={setSelectedTemplate}
              />
            ) : null}
          </CollectionTemplate>
        </div>
      </div>

      <TemplateCreateDialog
        template={selectedTemplate}
        onClose={() => setSelectedTemplate(null)}
      />
    </>
  )
}

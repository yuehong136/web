import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BrandGlyph } from '@/components/layout/brand-glyph'

const partOfDay = (hour: number) =>
  hour >= 5 && hour < 12
    ? 'morning'
    : hour >= 12 && hour < 18
      ? 'afternoon'
      : 'evening'

/**
 * The new-chat greeting: a tide chip (time of day, plus what the workspace can
 * draw on once those counts have loaded) and the page's one heading.
 */
export function HomeGreeting({
  appName,
  knowledgeTotal,
  mcpTotal,
}: {
  appName?: string
  knowledgeTotal: number | null
  mcpTotal: number | null
}) {
  const { t } = useTranslation()
  const [hour] = useState(() => new Date().getHours())
  const resources = [
    knowledgeTotal
      ? t('home.greeting.knowledge', { count: knowledgeTotal })
      : null,
    mcpTotal ? t('home.greeting.mcp', { count: mcpTotal }) : null,
  ].filter((item): item is string => Boolean(item))
  return (
    <div className="flex flex-col items-center gap-space-sm text-center">
      <p
        data-home-greeting
        className="flex max-w-full flex-wrap items-center justify-center gap-x-space-sm gap-y-space-2xs text-sm text-fg-muted"
      >
        <BrandGlyph className="size-5 shrink-0 text-fg" />
        <span>{t(`home.greeting.${partOfDay(hour)}`)}</span>
        {resources.length > 0 && (
          <span className="text-balance max-sm:basis-full max-sm:text-xs">
            <span className="max-sm:hidden" aria-hidden="true">
              {' · '}
            </span>
            {resources.length === 2
              ? t('home.greeting.availableBoth', {
                  first: resources[0],
                  second: resources[1],
                })
              : t('home.greeting.availableOne', { item: resources[0] })}
          </span>
        )}
      </p>
      <h1 className="text-2xl font-semibold tracking-tight text-pretty text-fg sm:text-4xl">
        {t('home.empty.title')}
      </h1>
      <p className="max-w-xl text-sm text-pretty text-fg-subtle">
        {appName
          ? t('home.empty.appDescription', { name: appName })
          : t('home.empty.description')}
      </p>
    </div>
  )
}

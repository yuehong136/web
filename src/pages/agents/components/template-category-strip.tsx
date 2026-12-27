import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { CATEGORY_ORDER, categoryLabelKey } from './template-category-config'
import './template-category-strip.css'

/**
 * The categories above the gallery, for as long as the shell keeps its
 * category panel out of sight: on a phone, on a tablet, or put away by hand.
 */
export function TemplateCategoryStrip({
  value,
  onChange,
  counts,
}: {
  value: string
  onChange: (key: string) => void
  counts: Record<string, number>
}) {
  const { t } = useTranslation()
  const strip = useRef<HTMLUListElement>(null)
  // A category from the address may be further along than the strip shows.
  useEffect(() => {
    strip.current
      ?.querySelector('[aria-pressed="true"]')
      ?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [value])
  return (
    <ul
      ref={strip}
      aria-label={t('agents.templateCategories')}
      className="template-strip"
    >
      {CATEGORY_ORDER.filter(
        ({ key }) => key === value || counts[key] !== undefined,
      ).map(({ key, icon: Icon }) => (
        <li key={key}>
          <button
            type="button"
            aria-pressed={key === value}
            onClick={() => onChange(key)}
          >
            <Icon className="size-icon-xs" aria-hidden="true" />
            {t(categoryLabelKey(key))}
            <span>{counts[key] ?? 0}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

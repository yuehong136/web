import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { descriptionsOf } from '../graph-text'

const FIRST = 3

/** What the documents say, one paragraph for each place it was read in. */
export function Descriptions({
  properties,
}: {
  properties: Record<string, unknown>
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const all = descriptionsOf(properties)
  const rest = all.length - FIRST
  if (!all.length)
    return (
      <p className="text-sm text-fg-subtle">
        {t('knowledge.graph.panel.noDescription')}
      </p>
    )
  return (
    <div className="flex flex-col items-start gap-space-sm">
      {(open ? all : all.slice(0, FIRST)).map((text) => (
        <p
          key={text}
          className="text-sm leading-relaxed break-words whitespace-pre-line text-fg-muted"
        >
          {text}
        </p>
      ))}
      {rest > 0 && (
        <Button
          type="button"
          variant="link"
          size="sm"
          className="px-0"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open
            ? t('knowledge.graph.panel.lessDescriptions')
            : t('knowledge.graph.panel.moreDescriptions', { count: rest })}
        </Button>
      )}
    </div>
  )
}

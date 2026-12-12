import { useId, useState } from 'react'
import { ChevronDown, ListChecks } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { FileKindTile } from '@/components/patterns/file-kind-tile'
import { Button } from '@/components/ui/button'
import type { AppearancePreset } from '@/themes'

/** Local example only. Changes to the workspace should keep the open source in view. */
export function AppearancePreview({ preset }: { preset: AppearancePreset }) {
  const { t } = useTranslation()
  const sourceId = useId()
  const followUpId = useId()
  const [showSource, setShowSource] = useState(false)
  const [showFollowUp, setShowFollowUp] = useState(false)
  return (
    <section
      aria-label={t('appearance.preview')}
      className="min-w-0 overflow-hidden rounded-radius-xl border border-line bg-surface shadow-elevation-low @4xl:sticky @4xl:top-0"
    >
      <div className="flex flex-wrap items-center justify-between gap-space-xs border-b border-line-subtle px-space-md py-space-base">
        <h2 className="text-sm font-semibold">
          {t('appearance.previewDescription')}
        </h2>
        <span className="rounded-radius-md bg-accent-soft px-space-sm py-space-2xs text-xs text-accent-fg">
          {t(`appearance.presets.${preset}.name`)}
        </span>
      </div>
      <div className="space-y-space-md p-space-md">
        <p className="ml-auto w-fit max-w-[90%] rounded-radius-xl rounded-br-radius-sm bg-accent-soft px-space-base py-space-sm text-sm text-fg">
          {t('appearance.previewQuestion')}
        </p>
        <div className="space-y-space-sm">
          <p className="flex items-center gap-space-xs text-xs text-fg-muted">
            <ListChecks className="size-icon-sm text-ai-fg" aria-hidden />
            {t('appearance.previewTrace')}
          </p>
          <p className="font-medium text-fg">{t('appearance.previewAnswer')}</p>
          <p className="[font-family:var(--font-reading)] text-sm leading-(--reading-line-height) text-fg">
            {t('appearance.previewDetail')}
          </p>
          <Button
            variant="ghost"
            size="sm"
            className="h-auto bg-citation-bg whitespace-normal text-citation-fg hover:bg-citation-bg-hover"
            leftIcon={<FileKindTile name="pdf" size="xs" />}
            aria-expanded={showSource}
            aria-controls={sourceId}
            onClick={() => setShowSource(!showSource)}
          >
            {t('appearance.previewSource')}
          </Button>
          <blockquote
            id={sourceId}
            hidden={!showSource}
            className="space-y-space-xs rounded-radius-lg bg-sunken p-space-base text-sm"
          >
            <p className="text-xs text-fg-muted">
              {t('appearance.previewDocument')}
            </p>
            <mark className="bg-highlight-bg text-highlight-fg">
              {t('appearance.previewSourceDetail')}
            </mark>
          </blockquote>
        </div>
        <div className="space-y-space-sm border-t border-line-subtle pt-space-base">
          <Button
            size="sm"
            className="group h-auto rounded-radius-full whitespace-normal"
            aria-expanded={showFollowUp}
            aria-controls={followUpId}
            onClick={() => setShowFollowUp(!showFollowUp)}
            rightIcon={
              <ChevronDown
                className="size-icon-sm group-aria-expanded:rotate-180"
                aria-hidden
              />
            }
          >
            {t('appearance.previewFollowUp')}
          </Button>
          <p
            id={followUpId}
            hidden={!showFollowUp}
            className="text-sm leading-relaxed text-fg"
          >
            {t('appearance.previewCalculation')}
          </p>
        </div>
      </div>
    </section>
  )
}

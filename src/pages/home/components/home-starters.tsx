import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { useHomeStore } from '@/stores/home'
import { starterSets } from '../constants'
import { useHomeAttachmentsContext } from '../hooks/use-home-attachments'

/** A suggestion edits the draft. It never submits or changes the source selection. */
export function HomeStarters({
  draft,
  onPick,
}: {
  draft: string
  onPick: (value: string) => void
}) {
  const { t } = useTranslation()
  const hasApp = useHomeStore((state) => state.selectedApps.length > 0)
  const tray = useHomeAttachmentsContext()
  const count = tray?.enabled ? tray.readyCount : 0
  const editing = Boolean(draft.trim())
  const actions = editing
    ? starterSets.draft
    : hasApp
      ? starterSets.app
      : count > 1
        ? starterSets.files
        : count === 1
          ? starterSets.file
          : starterSets.default

  const lines = draft.split('\n')
  return (
    <ul
      aria-label={t(
        editing ? 'home.empty.refinements' : 'home.empty.suggestions',
      )}
      className={
        actions.length === 4
          ? 'mx-auto grid grid-cols-2 gap-space-sm sm:flex sm:flex-wrap sm:justify-center'
          : 'flex flex-wrap justify-center gap-space-sm'
      }
    >
      {actions.map(({ key, icon: Icon }) => {
        const prompt = t(`home.starters.${key}Prompt`)
        const included = lines.includes(prompt)
        return (
          <li key={key} className="min-w-0">
            <Button
              variant="outline"
              size="sm"
              type="button"
              title={prompt}
              disabled={included}
              onClick={() => onPick(editing ? `${draft}\n\n${prompt}` : prompt)}
              className="min-h-[var(--control-height)] w-full gap-space-xs rounded-radius-full border-line-subtle px-space-base font-normal whitespace-normal text-fg-muted hover:border-ai-line hover:bg-ai-glow hover:text-fg"
            >
              <Icon aria-hidden className="size-icon-sm shrink-0 text-ai-fg" />
              {t(`home.starters.${key}`)}
            </Button>
          </li>
        )
      })}
    </ul>
  )
}

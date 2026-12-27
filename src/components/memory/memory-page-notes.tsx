import { useTranslation } from 'react-i18next'
import { CircleHelp } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'

/** What a page does and never does by itself, one click away from the work. */
export function MemoryPageNotes({ notes }: { notes: string[] }) {
  const { t } = useTranslation()
  const name = t('memory.page.notes')
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" className="text-fg-muted max-md:size-11">
          <CircleHelp aria-hidden="true" className="size-icon-sm" />
          <span className="max-md:sr-only">{name}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent aria-label={name} align="end" className="w-80">
        <ul className="list-disc space-y-space-sm pl-space-base text-sm leading-relaxed marker:text-fg-subtle">
          {notes.map((note) => (
            <li key={note}>{t(note)}</li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  )
}

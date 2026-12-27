import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Ellipsis } from 'lucide-react'
import {
  ActionMenu,
  ActionMenuContent,
  ActionMenuTrigger,
} from '@/components/ui/action-menu'
import { Button } from '@/components/ui/button'
import { lazyPanel } from '@/components/ui/lazy-panel'
import type { EditorMenuActions } from './items'

const EditorMenuItems = lazyPanel(async () => ({
  default: (await import('./items')).EditorMenuItems,
}))

/** Everything about the agent that is not needed all the time. */
export function EditorMenu(actions: EditorMenuActions) {
  const { t } = useTranslation()
  const [ready, setReady] = useState(false)
  const [open, setOpen] = useState(false)
  const preload = async () => {
    await EditorMenuItems.preload()
    setReady(true)
  }
  return (
    <ActionMenu
      open={open}
      onOpenChange={(next) => {
        // Opens with its items in place, so the keyboard finds the first one.
        if (next && !ready) void preload().then(() => setOpen(true))
        else setOpen(next)
      }}
    >
      <ActionMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('agent.editorMenu.title')}
          title={t('agent.editorMenu.title')}
          data-editor-menu=""
          onFocus={() => void preload()}
          onPointerEnter={() => void preload()}
        >
          <Ellipsis aria-hidden className="size-icon-md" />
        </Button>
      </ActionMenuTrigger>
      <ActionMenuContent align="end" className="min-w-56">
        <EditorMenuItems {...actions} />
      </ActionMenuContent>
    </ActionMenu>
  )
}

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LayoutTemplate } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { lazyPanel } from '@/components/ui/lazy-panel'
import type { Studio } from '@/pages/images/use-version-studio'
import { ns } from '@/pages/images/work-feedback'

const Templates = lazyPanel(async () => ({
  default: (await import('@/pages/images/template-library')).TemplateLibrary,
}))

export function TemplateAction({ studio: s }: { studio: Studio }) {
  const [open, show] = useState(false)
  const { t } = useTranslation()
  if (!s.support.templates || !s.draft.enabled) return null
  const label = t(ns + 'template.open')
  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="outline"
        title={label}
        aria-label={label}
        disabled={
          s.isBusy ||
          s.comparing ||
          s.title !== undefined ||
          !s.draft.online ||
          s.draft.unsynced
        }
        className="work-labeled"
        onClick={() => show(true)}
      >
        <LayoutTemplate />
        <span>{label}</span>
      </Button>
      {open && <Templates studio={s} close={() => show(false)} />}
    </>
  )
}

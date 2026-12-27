import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown, CircleAlert, Info, TriangleAlert } from 'lucide-react'
import { PageLoadingState } from '@/components/patterns'
import {
  ActionMenu,
  ActionMenuContent,
  ActionMenuLabel,
  ActionMenuRadioGroup,
  ActionMenuRadioItem,
  ActionMenuTrigger,
} from '@/components/ui/action-menu'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { useIsPhone } from '@/hooks/use-media-query'
import { SkillDocument } from './skill-document'
import { SkillFileTree } from './skill-file-tree'
import './skill-reader.css'

/** The files of a skill on the left, the open one beside them. */
export function SkillReader({
  files,
  loading,
  path,
  blob,
  error,
  onRetry,
  onSelect,
}: {
  files: readonly { path: string }[]
  loading: boolean
  /** The open file; empty while there is none. */
  path: string
  blob?: Blob
  error?: unknown
  onRetry?: () => void
  onSelect: (path: string) => void
}) {
  const { t } = useTranslation()
  const phone = useIsPhone()
  const [browsing, setBrowsing] = useState(false)
  if (loading)
    return <PageLoadingState title={t('skills.loading')} description="" />
  const tree = (
    <SkillFileTree
      files={files}
      selected={path}
      onSelect={(next) => {
        onSelect(next)
        setBrowsing(false)
      }}
    />
  )
  return (
    <div className="skill-reader">
      {phone ? (
        <Sheet open={browsing} onOpenChange={setBrowsing}>
          <SheetContent
            side="left"
            aria-describedby={undefined}
            className="scroll-area flex flex-col overflow-y-auto"
          >
            <SheetTitle>{t('skills.files')}</SheetTitle>
            {tree}
          </SheetContent>
        </Sheet>
      ) : (
        <nav
          aria-label={t('skills.files')}
          className="skill-reader-files scroll-area"
        >
          {tree}
        </nav>
      )}
      <SkillDocument
        path={path}
        blob={blob}
        error={error}
        onRetry={onRetry}
        onBrowse={phone ? () => setBrowsing(true) : undefined}
      />
    </div>
  )
}

const NOTICE = {
  info: { Icon: Info, color: 'text-fg-muted' },
  warning: { Icon: TriangleAlert, color: 'text-warning-fg' },
  error: { Icon: CircleAlert, color: 'text-danger-fg' },
}

/** One line above the text that says what is wrong and what to do about it. */
export function SkillNotice({
  tone = 'warning',
  action,
  children,
}: {
  tone?: keyof typeof NOTICE
  action?: ReactNode
  children: ReactNode
}) {
  const { Icon, color } = NOTICE[tone]
  return (
    <div className="skill-notice" role={tone === 'info' ? 'status' : 'alert'}>
      <Icon aria-hidden="true" className={`size-icon-sm shrink-0 ${color}`} />
      <p>{children}</p>
      {action}
    </div>
  )
}

interface VersionChoice {
  value: string
  options: { value: string; label: string }[]
  onChange: (value: string) => void
}

/** The versions as menu items, also inside the page menu on phones. */
export function VersionItems({ value, options, onChange }: VersionChoice) {
  const { t } = useTranslation()
  return (
    <ActionMenuRadioGroup
      aria-label={t('skills.version')}
      value={value}
      onValueChange={onChange}
    >
      <ActionMenuLabel aria-hidden="true">
        {t('skills.version')}
      </ActionMenuLabel>
      {options.map((option) => (
        <ActionMenuRadioItem
          key={option.value}
          value={option.value}
          className="max-md:min-h-11"
        >
          {option.label}
        </ActionMenuRadioItem>
      ))}
    </ActionMenuRadioGroup>
  )
}

export function VersionPicker({
  label,
  ...choice
}: VersionChoice & { label: string }) {
  const { t } = useTranslation()
  return (
    <ActionMenu>
      <ActionMenuTrigger asChild>
        <Button variant="outline">
          <span className="sr-only">{t('skills.version')} </span>
          <span className="max-w-40 truncate">{label}</span>
          <ChevronDown
            aria-hidden="true"
            className="size-icon-sm text-fg-muted"
          />
        </Button>
      </ActionMenuTrigger>
      <ActionMenuContent align="end">
        <VersionItems {...choice} />
      </ActionMenuContent>
    </ActionMenu>
  )
}

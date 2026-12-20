import { useTranslation } from 'react-i18next'
import {
  Check,
  ChevronDown,
  Clapperboard,
  Columns2,
  Download,
  Ellipsis,
  GitBranch,
  PanelsTopLeft,
  MessageSquarePlus,
  Pencil,
  Pin,
  PinOff,
  Star,
  Trash2,
  X,
} from 'lucide-react'
import {
  ActionMenu,
  ActionMenuContent,
  ActionMenuItem,
  ActionMenuTrigger,
} from '@/components/ui/action-menu'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ModalTitle } from '@/components/ui/modal-primitives'
import { TemplateAction } from '@/pages/images/template-action'
import type { Studio } from '@/pages/images/use-version-studio'
import { ns } from '@/pages/images/work-feedback'

function CreationMenu({ studio: s }: { studio: Studio }) {
  const { t } = useTranslation()
  return (
    <ActionMenu>
      <ActionMenuTrigger asChild>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="work-create"
          title={t(ns + 'continue')}
          aria-label={t(ns + 'continue')}
          disabled={
            !s.allowed.length || s.isBusy || s.dirty || s.title !== undefined
          }
        >
          <Pencil />
          <span>{t(ns + 'continue')}</span>
          <ChevronDown />
        </Button>
      </ActionMenuTrigger>
      <ActionMenuContent>
        {s.allowed.map((action) => (
          <ActionMenuItem key={action} onSelect={() => s.handoff(action)}>
            {t(ns + 'use.' + action)}
          </ActionMenuItem>
        ))}
      </ActionMenuContent>
    </ActionMenu>
  )
}

const focusName = (node: HTMLInputElement | null) => node?.select()

function Title({ studio: s }: { studio: Studio }) {
  const { t } = useTranslation()
  const title = s.work.title || t(ns + 'untitled')
  return (
    <div className="work-heading">
      <ModalTitle
        className={
          s.title === undefined ? 'truncate text-base font-semibold' : 'sr-only'
        }
        title={title}
      >
        {title}
      </ModalTitle>
      {s.title !== undefined ? (
        <form
          className="flex min-w-0 flex-1 items-center gap-space-xs"
          onSubmit={(event) => {
            event.preventDefault()
            s.saveTitle()
          }}
        >
          <Input
            aria-label={t(ns + 'title')}
            inputSize="sm"
            ref={focusName}
            value={s.title}
            maxLength={160}
            required
            disabled={s.isBusy}
            onChange={(e) => s.rename(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && !e.nativeEvent.isComposing) {
                e.stopPropagation()
                e.preventDefault()
                s.rename(undefined)
              }
            }}
          />
          <Button
            size="icon-sm"
            type="submit"
            variant="secondary"
            disabled={!s.title.trim() || s.isBusy}
            aria-label={t(ns + 'saveTitle')}
          >
            <Check />
          </Button>
          <Button
            size="icon-sm"
            type="button"
            variant="ghost"
            aria-label={t('common.cancel')}
            disabled={s.isBusy}
            onClick={() => s.rename(undefined)}
          >
            <X />
          </Button>
        </form>
      ) : (
        s.support.write && (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            title={t(ns + 'rename')}
            aria-label={t(ns + 'rename')}
            disabled={s.isBusy}
            onClick={() => s.rename(s.work.title)}
          >
            <Pencil />
          </Button>
        )
      )}
      {s.selected && s.title === undefined && (
        <span className="work-index">{'V' + s.selected.number}</span>
      )}
    </div>
  )
}

export function StudioActions({ studio: s }: { studio: Studio }) {
  const { t } = useTranslation()
  const { support, selected, work, isBusy, dirty } = s
  const primary = selected && work.primary_version_id === selected.id
  const canUse =
    selected &&
    selected.kind !== 'files' &&
    (selected.file_id || support.compose)
  const waiting = isBusy || s.title !== undefined
  const pinLabel = t(ns + (primary ? 'unpin' : 'pin'))
  const starLabel = t(ns + (selected?.favorite ? 'unstar' : 'star'))
  return (
    <header className="work-top">
      <Title studio={s} />
      <div className="work-actions">
        {support.write && selected && (
          <>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              title={starLabel}
              aria-label={starLabel}
              aria-pressed={selected.favorite}
              disabled={waiting}
              onClick={s.favorite}
            >
              <Star
                fill={selected.favorite ? 'currentColor' : 'none'}
                className={selected.favorite ? 'text-warning-fg' : ''}
              />
            </Button>
            {canUse && (
              <Button
                type="button"
                variant={primary ? 'secondary' : 'ghost'}
                size="sm"
                className="work-labeled"
                aria-label={pinLabel}
                title={pinLabel}
                aria-pressed={primary}
                disabled={waiting || dirty}
                onClick={s.pin}
              >
                {primary ? <PinOff /> : <Pin />}
                <span>{t(ns + (primary ? 'primary' : 'pin'))}</span>
              </Button>
            )}
          </>
        )}
        {canUse && work.version_count > 1 && (
          <Button
            type="button"
            variant={s.comparing ? 'secondary' : 'ghost'}
            size="icon-sm"
            disabled={waiting || dirty}
            aria-label={t('studio.images.compare')}
            title={t('studio.images.compare')}
            aria-pressed={s.comparing}
            onClick={() => s.setComparing(!s.comparing)}
          >
            <Columns2 />
          </Button>
        )}
        {canUse && support.write && support.edits && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="work-labeled"
            disabled={waiting || dirty || s.comparing || s.draft.unsynced}
            onClick={s.enterEdits}
            aria-label={t(ns + 'edits.open')}
            title={t(ns + 'edits.open')}
          >
            <MessageSquarePlus />
            <span>{t(ns + 'edits.open')}</span>
          </Button>
        )}
        <TemplateAction studio={s} />
        {s.draft.enabled && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="work-labeled"
            disabled={waiting || s.comparing || s.draft.list.isPending}
            onClick={s.draft.enter}
            aria-label={t(ns + 'layout.open')}
            title={t(ns + 'layout.open')}
          >
            <PanelsTopLeft />
            <span>{t(ns + 'layout.open')}</span>
          </Button>
        )}
        {support.write && s.layers && <CreationMenu studio={s} />}
        {canUse && support.render_formats.includes('png') && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="work-labeled"
            disabled={waiting || dirty}
            aria-label={t(ns + 'export')}
            title={t(ns + 'export')}
            onClick={() => s.render()}
          >
            <Download />
            <span>{t(ns + 'export')}</span>
          </Button>
        )}
        {s.layers && (
          <Button
            type="button"
            size="sm"
            className="work-save"
            disabled={waiting || !dirty || s.draft.unsynced}
            onClick={s.save}
          >
            <GitBranch />
            {t(ns + 'saveVersion')}
          </Button>
        )}
        {support.write && (
          <ActionMenu>
            <ActionMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={waiting}
                aria-label={t(ns + 'more')}
                title={t(ns + 'more')}
              >
                <Ellipsis />
              </Button>
            </ActionMenuTrigger>
            <ActionMenuContent>
              {canUse && support.render_formats.includes('png') && (
                <ActionMenuItem
                  disabled={dirty}
                  onSelect={() => s.render(true)}
                >
                  <Clapperboard />
                  {t('studio.videos.toVideo')}
                </ActionMenuItem>
              )}
              {selected && (
                <ActionMenuItem
                  danger
                  disabled={dirty}
                  onSelect={() => s.askRemove('version')}
                >
                  <Trash2 />
                  {t(ns + 'deleteVersion')}
                </ActionMenuItem>
              )}
              <ActionMenuItem
                danger
                disabled={dirty}
                onSelect={() => s.askRemove('work')}
              >
                <Trash2 />
                {t(ns + 'deleteWork')}
              </ActionMenuItem>
            </ActionMenuContent>
          </ActionMenu>
        )}
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className="work-close"
        aria-label={t('common.close')}
        disabled={isBusy}
        onClick={s.requestClose}
      >
        <X />
      </Button>
    </header>
  )
}

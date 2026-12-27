import React from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import {
  WorkbenchHeaderSlot,
  useWorkbenchHeader,
} from '@/components/layout/workbench-header'
import { Button } from '@/components/ui/button'
import { useIsPhone } from '@/hooks/use-media-query'
import { cn } from '@/lib/utils'
import {
  HeaderActionRow,
  type HeaderAction,
  type HeaderActionsValue,
} from './header-action-row'
import { PhoneRow } from './phone-row'
import type { PageBack } from './phone-title-row'
import { TitleCrumbs } from './title-crumbs'

type DeclaredActions = readonly (HeaderAction | false | null | undefined)[]

interface PageHeaderProps extends Omit<
  React.HTMLAttributes<HTMLDivElement>,
  'title'
> {
  title: React.ReactNode
  /** In the shell it is the first quiet line of the page, under the bar. */
  description?: React.ReactNode
  /** Declare a list to fold on phones; put the primary action last. */
  actions?: HeaderActionsValue
  /**
   * What is true of the page right now, e.g. its save state. Announced when it
   * changes: pass null, not undefined, while there is nothing to say.
   */
  status?: React.ReactNode
  /** The way up in the shell's bar, unless one of the actions is `back`. */
  back?: PageBack
  /**
   * What the page belongs to: the crumb before the title in the shell's bar, a
   * small line over it on phones. It links to where `back` leads.
   */
  context?: React.ReactNode
  /** Plain title for phones when `title` carries controls. */
  phoneTitle?: string
  /** Avatar or icon before the title. */
  leading?: React.ReactNode
  /** The rest shapes the row a page draws where there is no shell. */
  compact?: boolean
  wrapActions?: boolean
  align?: 'start' | 'center'
  surface?: 'default' | 'elevated' | 'plain'
  /**
   * Title font size. Defaults to `'lg'` (text-2xl). Use `'md'` (text-xl) for
   * dense detail headers (e.g. resource detail with avatar + stats).
   */
  titleSize?: 'md' | 'lg'
}

/**
 * The head of pages that stand outside the templates. Inside the shell its
 * title row is the shell's bar, as theirs is; share pages, embeds, dialogs and
 * pages within a template draw it inline.
 */
export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  description,
  actions,
  status,
  back,
  context,
  phoneTitle,
  leading,
  compact = false,
  wrapActions = false,
  align = 'start',
  surface = 'default',
  titleSize = 'lg',
  className,
  ...props
}) => {
  const folds = useIsPhone() && (!actions || Array.isArray(actions))
  const { bindRoot, placement, target } = useWorkbenchHeader(
    'title',
    Boolean(title),
  )
  if (folds || placement !== 'inline') {
    const row = folds ? (
      <PhoneRow
        title={phoneTitle ?? title}
        back={back}
        context={context}
        status={status}
        actions={actions}
      />
    ) : (
      <BarRow
        title={title}
        back={back}
        context={context}
        leading={leading}
        status={status}
        actions={actions}
      />
    )
    return (
      <div ref={bindRoot} data-slot="page-header" {...props}>
        <WorkbenchHeaderSlot
          placement={placement}
          target={target}
          inline={
            <header className="flex min-h-[var(--workbench-header-height)] items-center gap-space-xs border-b border-line-subtle bg-surface pr-space-xs pl-space-md">
              {row}
            </header>
          }
        >
          <div className="flex min-w-0 flex-1 items-center gap-space-xs">
            {row}
          </div>
        </WorkbenchHeaderSlot>
        {description ? (
          <p className="max-w-4xl px-space-lg pt-space-base text-sm text-fg-muted">
            {description}
          </p>
        ) : null}
      </div>
    )
  }
  return (
    <header
      ref={bindRoot}
      className={cn(
        surface !== 'plain' && 'border-b border-line-subtle',
        surface === 'elevated'
          ? 'bg-surface'
          : surface !== 'plain' && 'bg-surface',
        surface !== 'plain' &&
          (compact ? 'px-space-lg py-space-base' : 'px-space-lg py-space-lg'),
        className,
      )}
      {...props}
    >
      <div
        className={cn(
          'flex justify-between gap-space-lg',
          wrapActions && 'flex-wrap',
          align === 'center' ? 'items-center' : 'items-start',
        )}
      >
        <div
          className={cn(
            'flex min-w-0 flex-1 items-center gap-space-base',
            wrapActions && 'basis-60',
          )}
        >
          {leading || (back && !context) ? (
            <div className="flex shrink-0 items-center gap-space-sm">
              {back && !context ? <BackArrow back={back} /> : null}
              {leading}
            </div>
          ) : null}
          <div className="flex min-w-0 flex-1 flex-col gap-space-xs">
            {title ? (
              <h1
                className={cn(
                  'font-semibold text-fg',
                  titleSize === 'md' ? 'text-xl' : 'text-2xl',
                )}
              >
                {title}
              </h1>
            ) : null}
            {description ? (
              <p className="max-w-3xl text-sm text-fg-muted">{description}</p>
            ) : null}
          </div>
        </div>

        <HeaderActionRow
          actions={actions}
          status={status}
          className="flex shrink-0 items-center gap-space-sm"
        />
      </div>
    </header>
  )
}

/** The title row as wide screens show it in the shell's bar. */
function BarRow({
  title,
  back,
  context,
  leading,
  status,
  actions,
}: Pick<
  PageHeaderProps,
  'title' | 'back' | 'context' | 'leading' | 'status' | 'actions'
>) {
  const declared = Array.isArray(actions) ? (actions as DeclaredActions) : null
  const up: PageBack | undefined =
    back ?? toBack(declared?.find((action) => action && action.back))
  // The crumb leads up by itself; without one an arrow does.
  const crumbs = context ? [{ label: context, to: up?.to }] : []
  return (
    <>
      {up && !crumbs[0]?.to ? <BackArrow back={up} /> : null}
      {leading ? (
        <div className="flex shrink-0 items-center gap-space-sm">{leading}</div>
      ) : null}
      <div className="flex min-w-0 flex-1 items-center gap-space-xs">
        <TitleCrumbs crumbs={crumbs} compact />
        <h1
          className={cn(
            'min-w-0 text-base font-semibold tracking-tight text-fg',
            typeof title === 'string' && 'truncate',
          )}
        >
          {title}
        </h1>
      </div>
      <HeaderActionRow
        actions={
          declared?.filter((action) => action && !action.back) ?? actions
        }
        status={status}
        className="flex shrink-0 items-center gap-space-sm"
      />
    </>
  )
}

const toBack = (action?: HeaderAction | false | null): PageBack | undefined =>
  action
    ? {
        label: action.label,
        to: action.to,
        onSelect: (event) => action.onSelect?.(event.currentTarget, event),
      }
    : undefined

function BackArrow({ back: { label, to, onSelect } }: { back: PageBack }) {
  const props = {
    variant: 'ghost',
    size: 'icon',
    'aria-label': label,
    title: label,
  } as const
  const icon = <ArrowLeft className="size-icon-md" aria-hidden="true" />
  return to ? (
    <Button {...props} asChild>
      <Link to={to} onClick={onSelect}>
        {icon}
      </Link>
    </Button>
  ) : (
    <Button {...props} type="button" onClick={onSelect}>
      {icon}
    </Button>
  )
}

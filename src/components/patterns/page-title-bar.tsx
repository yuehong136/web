import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useIsPhone } from '@/hooks/use-media-query'
import { cn } from '@/lib/utils'
import {
  HeaderActions,
  declaredActions,
  type HeaderActionsValue,
} from './header-actions'
import { PhoneTitleRow, type PageBack } from './phone-title-row'
import { TitleCrumbs, type PageTitleCrumb } from './title-crumbs'

export type { PageTitleCrumb }

export interface PageTitleBarProps {
  title: ReactNode
  /** Ancestors shown before the title, e.g. the knowledge base name. */
  crumbs?: PageTitleCrumb[]
  /** The way up on phones; defaults to the nearest crumb with a route. */
  back?: PageBack
  /** The small line over the title on phones; defaults to the last crumb. */
  context?: ReactNode
  /** Avatar or icon before the title. */
  leading?: ReactNode
  /** Item count shown after the title. */
  count?: ReactNode
  /** Screen-reader wording for the count ("Apps: 20"). */
  countLabel?: string
  /** Second line: `InlineStats` or a short description. */
  subline?: ReactNode
  /**
   * What is true of the page right now, e.g. unsaved changes. Announced when it
   * changes: pass null, not undefined, while there is nothing to say.
   */
  status?: ReactNode
  /** Declare a list to fold on phones; put the primary action last. */
  actions?: HeaderActionsValue
  /**
   * `page` is the template's own 48px header row. `workbench` is the same
   * content laid into the shell card header: one line, the subline beside
   * the title. On phones both are one row (see `PhoneTitleRow`).
   */
  placement?: 'page' | 'workbench'
  className?: string
}

/**
 * The 48px page head shared by collection and detail templates: crumbs, the
 * h1 title, its count, an optional second line and trailing actions.
 */
export function PageTitleBar({
  title,
  crumbs = [],
  back,
  context = crumbs.at(-1)?.label,
  leading,
  count,
  countLabel,
  subline,
  status,
  actions,
  placement = 'page',
  className,
}: PageTitleBarProps) {
  const { t } = useTranslation()
  const workbench = placement === 'workbench'
  const Root = workbench ? 'div' : 'header'
  const phone = useIsPhone()
  // Content that cannot fold (an editor's own controls) keeps the wide layout.
  const folds = phone && declaredActions(actions) !== null
  const total =
    count !== undefined && count !== null ? (
      <span className="shrink-0 text-sm text-fg-subtle tabular-nums">
        {countLabel ? <span className="sr-only">{countLabel}</span> : null}
        <span aria-hidden={countLabel ? true : undefined}>{count}</span>
      </span>
    ) : null
  if (folds) {
    const up = crumbs.findLast((crumb) => crumb.to)
    const upLabel =
      typeof up?.label === 'string'
        ? t('common.patterns.header.backTo', { name: up.label })
        : t('common.back')
    return (
      <Root
        data-slot="page-title-bar"
        data-placement={placement}
        className={cn(
          'flex min-w-0 shrink-0 items-center gap-x-space-xs',
          workbench
            ? 'flex-1'
            : 'min-h-[var(--workbench-header-height)] flex-wrap border-b border-line-subtle pr-space-xs pl-space-md',
          className,
        )}
      >
        <PhoneTitleRow
          title={title}
          back={back ?? (up && { to: up.to, label: upLabel })}
          context={context}
          status={status}
          after={total}
          actions={<HeaderActions actions={actions} />}
        />
        {subline && !workbench ? (
          <div
            data-slot="page-title-subline"
            className="basis-full pb-space-sm"
          >
            {subline}
          </div>
        ) : null}
      </Root>
    )
  }
  return (
    <Root
      data-slot="page-title-bar"
      data-placement={placement}
      className={cn(
        'flex shrink-0 flex-wrap items-center gap-x-space-sm gap-y-space-xs',
        workbench
          ? '@container/title-bar min-w-0 flex-1'
          : 'min-h-[var(--workbench-header-height)] border-b border-line-subtle py-space-sm pr-space-sm pl-space-md',
        className,
      )}
    >
      {leading ? (
        <div className={cn('flex shrink-0', workbench && 'max-md:hidden')}>
          {leading}
        </div>
      ) : null}
      <div
        className={cn(
          'flex min-w-0 flex-1',
          workbench
            ? 'basis-40 items-center gap-space-sm'
            : 'basis-60 flex-col gap-space-2xs',
        )}
      >
        <div
          className={cn(
            'flex min-w-0 items-center gap-space-xs',
            workbench && 'max-md:flex-1',
          )}
        >
          <TitleCrumbs crumbs={crumbs} compact={workbench} />
          <h1 className="min-w-0 truncate text-base font-semibold tracking-tight text-fg">
            {title}
          </h1>
          {total}
        </div>
        {subline ? (
          <div
            data-slot="page-title-subline"
            title={
              workbench && typeof subline === 'string' ? subline : undefined
            }
            className={cn(
              'min-w-0',
              workbench && 'hidden truncate md:block',
              workbench &&
                (typeof subline === 'string' ? 'flex-1' : 'shrink-2'),
              typeof subline === 'string' && 'text-sm text-fg-muted',
            )}
          >
            {subline}
          </div>
        ) : null}
      </div>
      <HeaderActions
        status={status}
        actions={actions}
        className="flex max-w-full min-w-0 flex-wrap items-center gap-space-sm"
      />
    </Root>
  )
}

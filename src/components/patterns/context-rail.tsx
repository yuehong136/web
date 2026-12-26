import * as React from 'react'
import { Link } from 'react-router-dom'
import {
  ChevronDown,
  PanelLeft,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  ArrowLeft,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/tooltip'
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { cn } from '@/lib/utils'

export interface ContextRailItem {
  title: string
  href: string
  icon?: React.ComponentType<{ className?: string }>
  matcher?: (pathname: string) => boolean
  /** Other words a filter over the menu finds the item by. */
  keywords?: string
  badge?: number
  badgeLabel?: string
  onSelect?: () => void
}

export interface ContextRailGroup {
  label?: string
  items: ContextRailItem[]
}

/**
 * A search field above a long menu. It owns the query and hands back the
 * groups to show, so only the area that offers one loads it.
 */
export type NavigationFilter = React.ComponentType<{
  groups: ContextRailGroup[]
  children: (groups: ContextRailGroup[]) => React.ReactNode
  /** 44px targets on touch screens. */
  touch?: boolean
  onNavigate?: () => void
}>

interface ContextRailProps extends React.HTMLAttributes<HTMLElement> {
  title: string
  groups: ContextRailGroup[]
  currentPath: string
  navAriaLabel: string
  collapsed: boolean
  onCollapsedChange: (collapsed: boolean) => void
  labels: { expand: string; collapse: string; open: string; close: string }
  footer?: React.ReactNode | ((collapsed: boolean) => React.ReactNode)
  backLink?: { href: string; label: string }
  filter?: NavigationFilter
}

interface RailLinksProps {
  groups: ContextRailGroup[]
  currentPath: string
  collapsed: boolean
  touch?: boolean
  label: string
  onNavigate?: () => void
}

const RailLinks = ({
  groups,
  currentPath,
  collapsed,
  touch,
  label,
  onNavigate,
}: RailLinksProps) => (
  <nav
    aria-label={label}
    className="min-h-0 flex-1 overflow-y-auto px-space-sm py-space-sm"
  >
    {groups.map((group, index) => (
      <ul
        key={group.label ?? index}
        aria-label={group.label}
        className={cn(
          'flex flex-col gap-space-xs',
          index > 0 && 'mt-space-sm border-t border-line-subtle pt-space-sm',
        )}
      >
        {group.items.map((item) => {
          const Icon = item.icon
          const active = item.matcher
            ? item.matcher(currentPath)
            : currentPath === item.href
          return (
            <li key={item.href}>
              <Tooltip
                content={item.title}
                side="right"
                sideOffset={12}
                delayDuration={100}
                asChild
                disabled={!collapsed}
              >
                <Link
                  to={item.href}
                  onClick={() => {
                    item.onSelect?.()
                    onNavigate?.()
                  }}
                  aria-label={collapsed ? item.title : undefined}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex min-h-8 items-center gap-space-sm rounded-radius-md px-space-sm py-space-xs text-sm transition-colors focus-visible:ring-2 focus-visible:ring-line-focus focus-visible:outline-hidden focus-visible:ring-inset motion-reduce:transition-none',
                    touch && 'min-h-[44px]',
                    collapsed && 'justify-center px-0',
                    active
                      ? 'bg-fill-selected font-medium text-fg'
                      : 'text-fg-muted hover:bg-fill-hover hover:text-fg',
                  )}
                >
                  {Icon ? (
                    <Icon className="size-icon-sm shrink-0" />
                  ) : collapsed ? (
                    <span aria-hidden>{item.title.charAt(0)}</span>
                  ) : null}
                  <span className={collapsed ? 'sr-only' : 'flex-1 truncate'}>
                    {item.title}
                  </span>
                  {!collapsed && Boolean(item.badge) && (
                    <span
                      aria-label={item.badgeLabel}
                      className="rounded-radius-sm bg-sunken px-space-xs text-xs text-fg-muted tabular-nums"
                    >
                      {(item.badge ?? 0) > 99 ? '99+' : item.badge}
                    </span>
                  )}
                </Link>
              </Tooltip>
            </li>
          )
        })}
      </ul>
    ))}
  </nav>
)

/** Page navigation: a controlled desktop rail and an on-demand mobile drawer. */
export const ContextRail = ({
  title,
  groups,
  currentPath,
  navAriaLabel,
  collapsed,
  onCollapsedChange,
  labels,
  footer,
  backLink,
  filter: Filter,
  className,
  ...props
}: ContextRailProps) => {
  const [mobileOpen, setMobileOpen] = React.useState(false)
  const desktopId = React.useId()

  React.useEffect(() => {
    const query = window.matchMedia('(min-width: 768px)')
    const closeOnDesktop = () => {
      if (query.matches) setMobileOpen(false)
    }
    query.addEventListener('change', closeOnDesktop)
    return () => query.removeEventListener('change', closeOnDesktop)
  }, [])

  const renderLinks = (
    links: Omit<RailLinksProps, 'groups' | 'currentPath' | 'label'>,
  ) => {
    const list = (shown: ContextRailGroup[]) => (
      <RailLinks
        groups={shown}
        currentPath={currentPath}
        label={navAriaLabel}
        {...links}
      />
    )
    return Filter && !links.collapsed ? (
      <Filter groups={groups} touch={links.touch} onNavigate={links.onNavigate}>
        {list}
      </Filter>
    ) : (
      list(groups)
    )
  }
  const renderFooter = (compact: boolean) =>
    footer ? (
      <div className="shrink-0 border-t border-line-subtle p-space-sm">
        {typeof footer === 'function' ? footer(compact) : footer}
      </div>
    ) : null

  return (
    <>
      <aside
        {...props}
        id={desktopId}
        data-collapsed={collapsed}
        className={cn(
          'hidden h-full min-h-0 shrink-0 flex-col border-r border-line-subtle bg-canvas md:flex',
          collapsed ? 'w-[56px]' : 'w-[208px]',
          className,
        )}
      >
        {backLink && (
          <div className="px-space-sm pt-space-sm">
            <Tooltip
              content={backLink.label}
              side="right"
              sideOffset={12}
              delayDuration={100}
              asChild
              disabled={!collapsed}
            >
              <Button
                asChild
                variant="ghost"
                size="sm"
                className={cn(
                  'w-full justify-start px-space-sm text-fg-muted',
                  collapsed && 'justify-center px-0',
                )}
              >
                <Link to={backLink.href} aria-label={backLink.label}>
                  <ArrowLeft className="size-icon-sm" />
                  {!collapsed && (
                    <span className="truncate">{backLink.label}</span>
                  )}
                </Link>
              </Button>
            </Tooltip>
          </div>
        )}
        <div
          className={cn(
            'flex h-12 shrink-0 items-center gap-space-xs px-space-sm',
            collapsed ? 'justify-center' : 'justify-between',
          )}
        >
          <span
            className={
              collapsed
                ? 'sr-only'
                : 'min-w-0 truncate pl-space-sm text-sm font-medium text-fg'
            }
          >
            {title}
          </span>
          <Tooltip
            content={collapsed ? labels.expand : labels.collapse}
            side="right"
            sideOffset={12}
            delayDuration={100}
            asChild
          >
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={collapsed ? labels.expand : labels.collapse}
              aria-expanded={!collapsed}
              aria-controls={desktopId}
              onClick={() => onCollapsedChange(!collapsed)}
            >
              {collapsed ? (
                <PanelLeftOpen className="size-icon-sm" />
              ) : (
                <PanelLeftClose className="size-icon-sm" />
              )}
            </Button>
          </Tooltip>
        </div>
        {renderLinks({ collapsed })}
        {renderFooter(collapsed)}
      </aside>
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <div className="flex shrink-0 items-center border-b border-line-subtle bg-canvas px-space-sm py-space-xs md:hidden">
          <SheetTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              aria-label={labels.open}
              className="max-w-full justify-start"
            >
              <PanelLeft className="size-icon-sm" />
              <span className="truncate">{title}</span>
              <ChevronDown className="size-icon-sm" />
            </Button>
          </SheetTrigger>
        </div>
        <SheetContent
          side="left"
          showCloseButton={false}
          aria-describedby={undefined}
          className="flex w-[256px] flex-col gap-0 bg-canvas p-0 motion-reduce:animate-none sm:max-w-none"
        >
          <div className="flex h-12 shrink-0 items-center justify-between gap-space-sm border-b border-line-subtle px-space-base">
            <SheetTitle className="truncate text-sm font-medium text-fg">
              {title}
            </SheetTitle>
            <SheetClose asChild>
              <Button variant="ghost" size="icon-sm" aria-label={labels.close}>
                <X className="size-icon-sm" />
              </Button>
            </SheetClose>
          </div>
          {backLink && (
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="m-space-sm justify-start text-fg-muted"
            >
              <Link to={backLink.href} onClick={() => setMobileOpen(false)}>
                <ArrowLeft className="size-icon-sm" />
                {backLink.label}
              </Link>
            </Button>
          )}
          {renderLinks({
            collapsed: false,
            touch: true,
            onNavigate: () => setMobileOpen(false),
          })}
          {renderFooter(false)}
        </SheetContent>
      </Sheet>
    </>
  )
}

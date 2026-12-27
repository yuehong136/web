import * as React from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  Users,
  ChevronDown,
  LogOut,
  Monitor,
  Moon,
  Palette,
  Settings,
  Sun,
  User,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/tooltip'
import {
  ActionMenu,
  ActionMenuContent,
  ActionMenuItem,
  ActionMenuLabel,
  ActionMenuRadioGroup,
  ActionMenuRadioItem,
  ActionMenuSeparator,
  ActionMenuSub,
  ActionMenuSubContent,
  ActionMenuSubTrigger,
  ActionMenuTrigger,
} from '@/components/ui/action-menu'
import { useAuthStore, useUIStore } from '@/stores'
import { getTheme, setTheme, subscribeTheme, Theme } from '@/themes'
import { supportedLocales, type ProductLocale } from '@/locales/i18n'
import { useHomePlace } from '@/lib/chat-runs/home-activity'
import { cn } from '@/lib/utils'
import { usePendingTeamInvitations } from '@/hooks/use-pending-team-invitations'
import { useTeamStore } from '@/stores/team'
import { EntityAvatar } from '@/components/patterns/entity-avatar'
import { suppressAutoSignIn } from '@/pages/auth/feishu/flow-storage'

/** Shared account and appearance controls for global and settings navigation. */
export const SidebarUtilities = ({
  collapsed = false,
}: {
  collapsed?: boolean
}) => {
  const { t } = useTranslation()
  const location = useLocation()
  const navigate = useNavigate()
  const { pendingCount } = usePendingTeamInvitations()
  const setActiveTab = useTeamStore((state) => state.setActiveTab)
  const user = useAuthStore((state) => state.user)
  const authenticated = useAuthStore((state) => state.isAuthenticated)
  const logout = useAuthStore((state) => state.logout)
  const language = useUIStore((state) => state.language)
  const setLanguage = useUIStore((state) => state.setLanguage)
  const theme = React.useSyncExternalStore(
    subscribeTheme,
    getTheme,
    () => Theme.SYSTEM,
  )
  const name = user?.nickname || user?.username || t('layout.sidebar.user')
  const pendingLabel = t('layout.invitations.pending', { count: pendingCount })
  const pendingDescriptionId = React.useId()
  const homePlace = useHomePlace()
  const origin = location.pathname.startsWith('/settings')
    ? homePlace
    : location.pathname
  const handleLogout = async () => {
    // Inside the Feishu client the sign-in page would sign straight back in.
    suppressAutoSignIn()
    try {
      await logout()
    } catch (error) {
      console.error('Logout failed:', error)
    }
  }

  return (
    <div
      className={cn('flex items-center gap-space-xs', collapsed && 'flex-col')}
    >
      <ActionMenu>
        <Tooltip
          content={pendingCount > 0 ? `${name} · ${pendingLabel}` : name}
          side="right"
          sideOffset={12}
          delayDuration={100}
          asChild
          disabled={!collapsed}
        >
          <ActionMenuTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              aria-label={t('layout.sidebar.accountMenu', { name })}
              aria-describedby={
                pendingCount > 0 ? pendingDescriptionId : undefined
              }
              className={cn(
                'min-w-0 flex-1 justify-start px-space-xs text-fg-muted',
                collapsed && 'w-full justify-center',
              )}
            >
              <span className="relative shrink-0">
                <EntityAvatar
                  name={name}
                  src={user?.avatar}
                  seed={user?.id}
                  size="sm"
                  shape="circle"
                />
                {pendingCount > 0 && (
                  <>
                    <span
                      aria-hidden
                      data-pending-invitations={pendingCount}
                      className="absolute -top-space-2xs -right-space-2xs size-1.5 rounded-radius-full bg-fg-muted ring-2 ring-canvas"
                    />
                    <span id={pendingDescriptionId} className="sr-only">
                      {pendingLabel}
                    </span>
                  </>
                )}
              </span>
              {!collapsed && (
                <>
                  <span className="min-w-0 flex-1 truncate text-left">
                    {name}
                  </span>
                  <ChevronDown className="size-icon-sm shrink-0" />
                </>
              )}
            </Button>
          </ActionMenuTrigger>
        </Tooltip>
        <ActionMenuContent side="top" align="start" className="w-56">
          <ActionMenuLabel className="flex items-center gap-space-sm px-space-sm py-space-sm text-sm font-normal text-fg">
            <EntityAvatar
              name={name}
              src={user?.avatar}
              seed={user?.id}
              size="lg"
              shape="circle"
            />
            <div className="min-w-0">
              <p className="truncate font-medium">{name}</p>
              {user?.email && (
                <p className="truncate text-xs font-normal text-fg-muted">
                  {user.email}
                </p>
              )}
            </div>
          </ActionMenuLabel>
          <ActionMenuSeparator />
          {authenticated ? (
            <>
              <ActionMenuItem asChild>
                <NavLink to="/settings" state={{ returnTo: origin }}>
                  <Settings className="size-icon-sm" />
                  {t('layout.sidebar.settings')}
                </NavLink>
              </ActionMenuItem>
            </>
          ) : (
            <ActionMenuItem asChild>
              <NavLink to="/auth/login">
                <User className="size-icon-sm" />
                {t('layout.sidebar.login')}
              </NavLink>
            </ActionMenuItem>
          )}
          {authenticated && pendingCount > 0 && (
            <ActionMenuItem
              onSelect={() => {
                setActiveTab('joined-teams')
                navigate('/settings/team', { state: { returnTo: origin } })
              }}
            >
              <Users className="size-icon-sm" />
              <span className="flex-1">{t('layout.invitations.title')}</span>
              <span className="rounded-radius-sm bg-sunken px-space-xs text-xs text-fg-muted tabular-nums">
                {pendingCount > 99 ? '99+' : pendingCount}
              </span>
            </ActionMenuItem>
          )}
          <ActionMenuSub>
            <ActionMenuSubTrigger>
              <Palette className="size-icon-sm" />
              {t('layout.sidebar.preferences')}
            </ActionMenuSubTrigger>
            <ActionMenuSubContent
              sideOffset={6}
              collisionPadding={8}
              className="w-52"
            >
              <ActionMenuLabel className="px-space-sm py-space-xs text-xs text-fg-muted">
                {t('layout.sidebar.theme')}
              </ActionMenuLabel>
              <ActionMenuRadioGroup
                value={theme}
                onValueChange={(value) => setTheme(value as Theme)}
              >
                <ActionMenuRadioItem value={Theme.LIGHT}>
                  <Sun className="size-icon-sm" />
                  {t('layout.sidebar.lightTheme')}
                </ActionMenuRadioItem>
                <ActionMenuRadioItem value={Theme.DARK}>
                  <Moon className="size-icon-sm" />
                  {t('layout.sidebar.darkTheme')}
                </ActionMenuRadioItem>
                <ActionMenuRadioItem value={Theme.SYSTEM}>
                  <Monitor className="size-icon-sm" />
                  {t('layout.sidebar.systemTheme')}
                </ActionMenuRadioItem>
              </ActionMenuRadioGroup>
              <ActionMenuSeparator />
              <ActionMenuItem asChild>
                <NavLink to="/settings/appearance" state={{ returnTo: origin }}>
                  <Palette className="size-icon-sm" />
                  {t('layout.sidebar.preferences')}
                </NavLink>
              </ActionMenuItem>
              <ActionMenuLabel className="px-space-sm py-space-xs text-xs text-fg-muted">
                {t('layout.sidebar.language')}
              </ActionMenuLabel>
              <ActionMenuRadioGroup
                value={language}
                onValueChange={(value) => setLanguage(value as ProductLocale)}
              >
                {supportedLocales.map((locale) => (
                  <ActionMenuRadioItem key={locale.code} value={locale.code}>
                    {locale.nativeLabel}
                  </ActionMenuRadioItem>
                ))}
              </ActionMenuRadioGroup>
            </ActionMenuSubContent>
          </ActionMenuSub>
          {authenticated && (
            <>
              <ActionMenuSeparator />
              <ActionMenuItem danger onSelect={() => void handleLogout()}>
                <LogOut className="size-icon-sm" />
                {t('layout.sidebar.logout')}
              </ActionMenuItem>
            </>
          )}
        </ActionMenuContent>
      </ActionMenu>
    </div>
  )
}

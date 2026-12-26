import * as React from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ROUTES } from '@/constants'
import { PlatformKind, useApplicationComposition } from '@/platform'
import { useHomeStore } from '@/stores/home'
import { useUIStore } from '@/stores/ui'
import {
  getKeyboardCommand,
  isEditableKeyboardTarget,
  isShortcutAllowedInEditable,
} from './keyboard'
import { getDesktopActivityForPath, getDestinationForPath } from './navigation'
import { recentDestinations } from './recent-destinations'
import { CommandRegistry } from './registry'
import {
  CommandCategory,
  CommandScope,
  isProductCommandId,
  ProductCommandId,
  type ProductCommand,
} from './types'

interface CommandContextValue {
  commands: ProductCommand[]
  execute: (id: ProductCommandId) => Promise<boolean>
}

const CommandContext = React.createContext<CommandContextValue | undefined>(
  undefined,
)

// The palette including its entity lists is fetched the first time it opens.
const CommandPalette = React.lazy(() =>
  import('./command-palette').then((module) => ({
    default: module.CommandPalette,
  })),
)

export const ApplicationCommandProvider: React.FC<React.PropsWithChildren> = ({
  children,
}) => {
  const navigate = useNavigate()
  const location = useLocation()
  const { commandSource, platform } = useApplicationComposition()
  const useRendererShortcuts =
    platform.kind === PlatformKind.WEB || !platform.capabilities().nativeMenu
  const [registry] = React.useState(() => new CommandRegistry())
  const [paletteOpen, setPaletteOpen] = React.useState(false)
  // Stays mounted after the first open, so closing can animate and restore focus.
  const [paletteRequested, setPaletteRequested] = React.useState(false)
  const paletteOpenRef = React.useRef(false)
  const revision = React.useSyncExternalStore(
    registry.subscribe,
    registry.getRevision,
    registry.getRevision,
  )
  const previousFocus = React.useRef<HTMLElement | null>(null)

  const setCommandPaletteOpen = React.useCallback((open: boolean) => {
    if (open) {
      if (paletteOpenRef.current) return
      // A native modal paints over the palette and makes it inert: it would
      // wait there unseen until that dialog closes.
      if (document.querySelector('dialog:modal')) return
      paletteOpenRef.current = true
      previousFocus.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null
      setPaletteRequested(true)
      setPaletteOpen(true)
      return
    }

    if (!paletteOpenRef.current) return
    paletteOpenRef.current = false
    setPaletteOpen(false)
    window.requestAnimationFrame(() => {
      previousFocus.current?.focus()
      previousFocus.current = null
    })
  }, [])

  React.useEffect(() => {
    const destination = getDestinationForPath(location.pathname)
    if (destination) recentDestinations.remember(destination)
  }, [location.pathname])

  React.useEffect(() => {
    if (platform.kind !== PlatformKind.DESKTOP) return
    const activity = getDesktopActivityForPath(location.pathname)
    if (activity) useUIStore.getState().setDesktopActivity(activity)
  }, [location.pathname, platform.kind])

  React.useEffect(() => {
    const commands: ProductCommand[] = [
      {
        id: ProductCommandId.OPEN_PALETTE,
        titleKey: 'desktop.commands.openPalette',
        fallbackTitle: 'Open command palette',
        category: CommandCategory.APPLICATION,
        scope: CommandScope.GLOBAL,
        shortcut: '⌘/Ctrl K',
        run: () => setCommandPaletteOpen(true),
      },
      {
        id: ProductCommandId.NEW_CONVERSATION,
        titleKey: 'desktop.commands.newConversation',
        fallbackTitle: 'New conversation',
        category: CommandCategory.CONVERSATION,
        scope: CommandScope.GLOBAL,
        shortcut:
          platform.kind === PlatformKind.DESKTOP
            ? '⌘/Ctrl N'
            : '⌘/Ctrl Shift O',
        run: () => {
          // Home clears the current chat (free or app mode) and focuses its
          // composer on the request, also when it is already showing.
          useHomeStore.getState().startNewConversation()
          navigate(ROUTES.HOME)
        },
      },
      {
        id: ProductCommandId.TOGGLE_SIDEBAR,
        titleKey: 'desktop.commands.toggleSidebar',
        fallbackTitle: 'Toggle context panel',
        category: CommandCategory.VIEW,
        scope: CommandScope.GLOBAL,
        shortcut: '⌘/Ctrl B',
        run: () => {
          const state = useUIStore.getState()
          if (platform.kind === PlatformKind.DESKTOP) {
            state.toggleDesktopSidebar()
          } else {
            state.toggleSidebar()
          }
        },
      },
      {
        id: ProductCommandId.NAVIGATE_HOME,
        titleKey: 'desktop.commands.goHome',
        fallbackTitle: 'Go home',
        category: CommandCategory.NAVIGATION,
        scope: CommandScope.GLOBAL,
        run: () => navigate(ROUTES.HOME),
      },
      {
        id: ProductCommandId.NAVIGATE_SEARCH,
        titleKey: 'desktop.commands.goSearch',
        fallbackTitle: 'Go to search',
        category: CommandCategory.NAVIGATION,
        scope: CommandScope.GLOBAL,
        run: () => navigate(ROUTES.SEARCH),
      },
      {
        id: ProductCommandId.NAVIGATE_SETTINGS,
        titleKey: 'desktop.commands.goSettings',
        fallbackTitle: 'Open settings',
        category: CommandCategory.NAVIGATION,
        scope: CommandScope.GLOBAL,
        shortcut: '⌘/Ctrl ,',
        run: () => navigate(ROUTES.SETTINGS),
      },
      {
        id: ProductCommandId.NAVIGATE_BACK,
        titleKey: 'desktop.commands.back',
        fallbackTitle: 'Go back',
        category: CommandCategory.NAVIGATION,
        scope: CommandScope.GLOBAL,
        run: () => navigate(-1),
      },
      {
        id: ProductCommandId.NAVIGATE_FORWARD,
        titleKey: 'desktop.commands.forward',
        fallbackTitle: 'Go forward',
        category: CommandCategory.NAVIGATION,
        scope: CommandScope.GLOBAL,
        run: () => navigate(1),
      },
    ]

    const disposers = commands.map((command) => registry.register(command))
    return () => disposers.reverse().forEach((dispose) => dispose())
  }, [navigate, platform.kind, registry, setCommandPaletteOpen])

  const execute = React.useCallback(
    async (id: ProductCommandId) => {
      const executed = await registry.execute(id, {
        closePalette: () => setCommandPaletteOpen(false),
      })
      if (id !== ProductCommandId.OPEN_PALETTE && executed) {
        setCommandPaletteOpen(false)
      }
      return executed
    },
    [registry, setCommandPaletteOpen],
  )

  React.useEffect(
    () =>
      commandSource.subscribe((id) => {
        if (isProductCommandId(id)) void execute(id)
      }),
    [commandSource, execute],
  )

  React.useEffect(() => {
    if (!useRendererShortcuts) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229) return

      const id = getKeyboardCommand(event)
      if (!id) return
      // Typing keeps its keys; only the palette opens from a field, and only
      // when the field's own editor did not take the key.
      if (
        isEditableKeyboardTarget(event.target) &&
        (!isShortcutAllowedInEditable(id) || event.defaultPrevented)
      )
        return

      event.preventDefault()
      void execute(id)
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [execute, useRendererShortcuts])

  const commands = React.useMemo(() => {
    void revision
    return registry.list()
  }, [registry, revision])
  const value = React.useMemo(
    () => ({ commands, execute }),
    [commands, execute],
  )

  return (
    <CommandContext.Provider value={value}>
      {children}
      {paletteRequested ? (
        <React.Suspense fallback={null}>
          <CommandPalette
            commands={commands}
            open={paletteOpen}
            onOpenChange={setCommandPaletteOpen}
            onExecute={(command) => void execute(command.id)}
          />
        </React.Suspense>
      ) : null}
    </CommandContext.Provider>
  )
}

/** For shared chrome that also renders outside the command provider. */
export const useOptionalApplicationCommands = () =>
  React.useContext(CommandContext)

export const useApplicationCommands = () => {
  const context = React.useContext(CommandContext)
  if (!context) {
    throw new Error(
      'useApplicationCommands must be used within ApplicationCommandProvider',
    )
  }
  return context
}

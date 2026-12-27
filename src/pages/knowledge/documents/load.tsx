import { lazyPanel } from '@/components/ui/lazy-panel'

/**
 * The dialogs with whole forms in them (metadata, parsing method, re-parse).
 * On a slow connection the message says that the dialog is on its way.
 */
export const DocumentSettingsDialogs = lazyPanel(
  async () => ({
    default: (await import('./components/document-settings-dialogs'))
      .DocumentSettingsDialogs,
  }),
  undefined,
  'fixed right-space-lg bottom-space-lg z-30 rounded-radius-lg border border-line-subtle bg-raised p-space-md shadow-elevation-medium',
)

/** For the buttons and menus that lead to them, so they open at once. */
export const preloadDocumentSettings = () =>
  void DocumentSettingsDialogs.preload()

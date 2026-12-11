import { ensureAllSchemeSheets } from '@/themes/scheme-sheets'

/**
 * The appearance page together with every scheme's style sheet. The page shows
 * the schemes side by side, so none of its previews starts in another
 * scheme's colours.
 */
export async function loadAppearancePage() {
  const [page] = await Promise.all([
    import('./appearance-page'),
    ensureAllSchemeSheets(),
  ])
  return page
}

import { prefersLessData } from '@/lib/idle'
import { lazyPanel } from '@/components/ui/lazy-panel'

/** The import dialog, whose code comes with the first sign of an import. */
export const ImportAgentDialog = lazyPanel(
  async () => ({
    default: (await import('./import-agent-dialog')).ImportAgentDialog,
  }),
  <></>,
)

export const warmImport = () => {
  if (!prefersLessData()) void ImportAgentDialog.preload()
}

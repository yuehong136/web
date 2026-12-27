import { lazyPanel } from '@/components/ui/lazy-panel'

/** Not needed to draw the graph, so it comes after the code that is. */
export const EditorOverview = lazyPanel(async () => ({
  default: (await import('./panel')).EditorOverviewPanel,
}))

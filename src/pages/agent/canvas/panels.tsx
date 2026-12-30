import { useEffect, useState, type ComponentType } from 'react'
import { whenIdle } from '@/lib/idle'
import { productLocaleRuntime } from '@/locales/i18n'
import { LocaleResourceBoundary } from '@/locales/locale-boundary'
import { onDemandPanel } from '../components/on-demand-panel'
import type { FormSheetProps } from '../features/form-sheet'
import useGraphStore from '../store'
import { selectNodeContents } from '../utils/node-contents'
import { NodePickerPanel } from './node-picker'

/**
 * The panels that open over the canvas. Node forms (prompt editor, schema
 * validation) and the run workbenches (Markdown, chat) are most of the
 * editor's code, and none of it is needed to show the graph: each loads when
 * it first opens, or earlier through `warmCanvasPanels`.
 */
const FormSheet = onDemandPanel(async () => ({
  default: (await import('../features/form-sheet')).FormSheet,
}))
const RuntimeWorkbenchPanel = onDemandPanel(async () => ({
  default: (await import('../features/runtime-workbench')).RuntimeWorkbench,
}))
const PipelineWorkbenchPanel = onDemandPanel(async () => ({
  default: (await import('../features/pipeline-workbench')).PipelineWorkbench,
}))
const SingleStepDebugPanel = onDemandPanel(async () => ({
  default: (
    await import('../features/form-sheet/components/single-step-debug-sheet')
  ).SingleStepDebugSheet,
}))

/** Mounts a panel when it first opens and keeps it: what was typed in it is
 * still there when it opens again, and closing can animate. */
function mountOnOpen<Props extends { open: boolean }>(
  Panel: ComponentType<Props>,
  preloadWithKnowledge?: () => Promise<void>,
) {
  return function PanelOnOpen(props: Props) {
    const [opened, setOpened] = useState(props.open)
    if (props.open && !opened) setOpened(true)
    // A quick open can beat the idle warm-up. Fetch the panel alongside its
    // translations, and keep its draft mounted across language changes.
    useEffect(() => {
      if (opened) void preloadWithKnowledge?.()
    }, [opened])
    if (!opened) return null
    const panel = <Panel {...props} />
    return preloadWithKnowledge ? (
      <LocaleResourceBoundary
        runtime={productLocaleRuntime}
        namespaces={['knowledge']}
      >
        {panel}
      </LocaleResourceBoundary>
    ) : (
      panel
    )
  }
}

export const RuntimeWorkbench = mountOnOpen(
  RuntimeWorkbenchPanel,
  RuntimeWorkbenchPanel.preload,
)
export const PipelineWorkbench = mountOnOpen(PipelineWorkbenchPanel)
export const SingleDebugSheet = mountOnOpen(SingleStepDebugPanel)

/** Follows the configuration of the open node, not its position. */
export const ClickedNodeForm = mountOnOpen(function ClickedNodeForm(
  props: Omit<FormSheetProps, 'node'>,
) {
  const node = useGraphStore((state) =>
    selectNodeContents(state).find((item) => item.id === state.clickedNodeId),
  )
  return <FormSheet {...props} node={node} />
}, FormSheet.preload)

/**
 * Fetches the panels an editor is likely to open next, one at a time: each
 * import runs its modules, which is main-thread work. Returns a function that
 * stops after the current one.
 */
export function warmCanvasPanels(mode: 'agent' | 'pipeline'): () => void {
  const queue = [
    NodePickerPanel,
    FormSheet,
    mode === 'pipeline' ? PipelineWorkbenchPanel : RuntimeWorkbenchPanel,
    SingleStepDebugPanel,
  ]
  let cancel = () => {}
  let stopped = false
  const next = () => {
    const panel = queue.shift()
    if (!panel) return
    void panel.preload().then(() => {
      if (!stopped) cancel = whenIdle(next)
    })
  }
  next()
  return () => {
    stopped = true
    cancel()
  }
}

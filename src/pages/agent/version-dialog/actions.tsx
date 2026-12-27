import type { MouseEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  ArchiveRestore,
  CopyPlus,
  Download,
  GitCommitHorizontal,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Marker, MarkerContent, MarkerIcon } from '@/components/ui/marker'
import { agentQueryKeys } from '@/hooks/agent-query-keys'
import { downloadJsonFile } from '@/lib/download'
import { toast } from '@/lib/toast'
import type { AgentFlow } from '@/types/agent'
import { parseDslPayload } from '../adapters/flow'
import { useCanvasState } from '../canvas/canvas-state'
import { AgentDialogueMode, Operator } from '../constant'
import { sameCanvas } from './compare'
import type { Version } from './history'
import type { RestoreSource } from './restore-dialog'
import { exportGraph, isAgentSnapshot, type Snapshot } from './snapshot'

const runsOnWebhook = (snapshot: Snapshot | null) =>
  !!snapshot?.graph.nodes.some(
    ({ data }) =>
      data.label === Operator.Begin &&
      (data.form as { mode?: unknown } | undefined)?.mode ===
        AgentDialogueMode.Webhook,
  )

/** Focused first: WebKit does not focus a button that is clicked, and a dialog
 * gives the focus back to where it was. */
const pressed = (action: () => void) => (event: MouseEvent<HTMLElement>) => {
  event.currentTarget.focus({ preventScroll: true })
  action()
}

/** What can be done with the version that is looked at. */
export function VersionActions({
  canvasId,
  version,
  snapshot,
  current,
  published,
  allowCopy,
  pipeline,
  foreign,
  loading,
  onCopy,
  onRestore,
}: {
  canvasId: string
  version: Version
  snapshot: Snapshot
  /** What is on the canvas now, unsaved edits included. */
  current: Snapshot | null
  published: boolean
  allowCopy: boolean
  pipeline?: boolean
  /** Somebody else's agent, which can be read but not saved. */
  foreign?: boolean
  loading: boolean
  onCopy: () => void
  onRestore: (source: Pick<RestoreSource, 'dsl' | 'audience'>) => void
}) {
  const { t } = useTranslation()
  const held = useCanvasState((state) => state.held)
  const stored = useQueryClient().getQueryData<AgentFlow>(
    agentQueryKeys.version(canvasId, version.id),
  )?.dsl
  const copyable = allowCopy && isAgentSnapshot(snapshot)
  const refusal = version.empty
    ? 'empty'
    : current && sameCanvas(current, snapshot)
      ? 'same'
      : foreign
        ? 'foreign'
        : held
  const runnable = Object.keys(parseDslPayload(stored)?.components ?? {}).length
  const notes = [
    refusal
      ? t(`agent.delivery.checkpoint.notRestorable.${refusal}`)
      : !runnable && t('agent.delivery.checkpoint.restoreGraphOnly'),
    !copyable && !pipeline && t('agent.delivery.checkpoint.unsupported'),
  ].filter(Boolean)

  function exportVersion() {
    try {
      downloadJsonFile(exportGraph(snapshot), version.name + '.json')
    } catch {
      toast.error(t('agent.delivery.checkpoint.exportFailed'))
    }
  }

  return (
    <div className="shrink-0 space-y-space-sm px-space-md py-space-base md:px-space-lg">
      {/* shadcn/ui CheckpointDemo (MIT). Its action uses our selected, read-only snapshot. */}
      <Marker
        variant="separator"
        className="agent-version-actions gap-space-xs"
      >
        <MarkerContent className="inline-flex max-w-full flex-wrap items-center justify-center gap-space-sm">
          <MarkerIcon className="hidden md:inline-flex">
            <GitCommitHorizontal />
          </MarkerIcon>
          <span className="hidden max-w-48 truncate md:inline">
            {version.name}
          </span>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label={t('agents.exportJson')}
            title={t('agents.exportJson')}
            disabled={loading}
            onClick={exportVersion}
          >
            <Download aria-hidden />
          </Button>
          {copyable && (
            <Button
              type="button"
              variant="outline"
              disabled={loading}
              onClick={pressed(onCopy)}
            >
              <CopyPlus aria-hidden className="hidden md:block" />
              {t('agent.delivery.checkpoint.copy')}
            </Button>
          )}
          {!refusal && stored && (
            <Button
              type="button"
              disabled={loading}
              onClick={pressed(() =>
                onRestore({
                  dsl: stored,
                  audience: pipeline
                    ? 'pipeline'
                    : runsOnWebhook(snapshot) || runsOnWebhook(current)
                      ? 'webhook'
                      : published
                        ? 'published'
                        : 'draft',
                }),
              )}
            >
              <ArchiveRestore aria-hidden className="hidden md:block" />
              {t('agent.delivery.checkpoint.restore')}
            </Button>
          )}
        </MarkerContent>
      </Marker>
      {notes.length > 0 && (
        <p className="text-center text-sm text-fg-muted">{notes.join(' ')}</p>
      )}
    </div>
  )
}

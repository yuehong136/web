import { lazy, Suspense, useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useTypedTranslation } from '@/locales/use-typed-translation'
import type { ArtifactRef } from '@/lib/ai-workspace/contracts'
import type { ReferenceChunk } from '@/utils/reference-replacer'
import { EvidenceSourceDetail } from './evidence-source-detail'
import { EvidenceChunkList } from './evidence-chunk-list'

const ArtifactDetailPanel = lazy(() =>
  import('@/components/chat/artifact-detail-panel').then((module) => ({
    default: module.ArtifactDetailPanel,
  })),
)

export type EvidenceTab = 'sources' | 'chunks' | 'artifacts'

export interface EvidenceSelection {
  chunk: ReferenceChunk
  references: ReferenceChunk[]
  cited?: ReferenceChunk[]
  messageId?: string
}

export interface EvidencePanelProps {
  tab: EvidenceTab
  returnFocusTargets?: readonly HTMLElement[]
  onTabChange: (tab: EvidenceTab) => void
  reference?: EvidenceSelection
  artifact?: ArtifactRef
  scopeKey: string
  onSelectChunk: (chunk: ReferenceChunk) => void
  onArtifactStateChange: (
    id: string,
    state: ArtifactRef['state'],
    mediaType?: string,
  ) => void
  onClose: () => void
}

const BODY =
  'mt-0 min-h-0 flex-1 overflow-y-auto overscroll-contain p-space-md data-[state=inactive]:hidden'

/**
 * Evidence for one answer: the selected source with its combined, vector and
 * keyword scores, every retrieved chunk, and generated artifacts. Panels stay
 * mounted so each keeps its scroll position while the reader switches tabs.
 */
export function EvidencePanel({
  tab,
  returnFocusTargets,
  onTabChange,
  reference,
  artifact,
  scopeKey,
  onSelectChunk,
  onArtifactStateChange,
  onClose,
}: EvidencePanelProps) {
  const { t } = useTypedTranslation('chat.aiWorkspace')
  const panel = useRef<HTMLDivElement>(null)
  const sources = useRef<HTMLDivElement>(null)
  const chunk = reference?.chunk
  // Only an explicit open supplies new targets. Loading an artifact or
  // switching tabs must never interrupt typing in the main workspace.
  useEffect(() => {
    const dock = panel.current
    if (!dock?.closest('[data-workspace-detail]')) return
    // An unavailable tab becomes a registered Base UI tab during this
    // commit. Wait for its roving index before moving keyboard focus.
    queueMicrotask(() => {
      if (
        panel.current !== dock ||
        !returnFocusTargets?.some((target) => target === document.activeElement)
      )
        return
      dock
        .querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
        ?.focus({ preventScroll: true })
    })
  }, [returnFocusTargets])
  // Another chunk opens at its top, not at the scroll position of the last one.
  useEffect(() => {
    if (sources.current) sources.current.scrollTop = 0
  }, [chunk])
  const count = reference?.references.length ?? 0
  const citedCount = reference?.cited?.length ?? count
  return (
    <Tabs
      ref={panel}
      value={tab}
      onKeyDown={(event) => {
        if (
          event.key === 'Escape' &&
          !event.defaultPrevented &&
          event.currentTarget.contains(event.target as Node) &&
          event.currentTarget.closest('[data-workspace-detail]')
        ) {
          event.preventDefault()
          onClose()
        }
      }}
      onValueChange={(value) => onTabChange(value as EvidenceTab)}
      className="flex h-full min-h-0 flex-col bg-surface"
      data-workspace-resources
    >
      <div className="flex shrink-0 items-stretch gap-space-sm border-b border-line ps-space-md pe-space-sm">
        <TabsList className="scrollbar-none min-w-0 gap-space-sm overflow-x-auto border-b-0">
          {reference && (
            <>
              <TabsTrigger value="sources">
                {t('sources')}
                {citedCount > 0 && (
                  <span className="font-mono text-xs font-normal text-fg-subtle">
                    {citedCount}
                  </span>
                )}
              </TabsTrigger>
              <TabsTrigger value="chunks">
                {t('chunks')}
                <span className="font-mono text-xs font-normal text-fg-subtle">
                  {count}
                </span>
              </TabsTrigger>
            </>
          )}
          {artifact && (
            <TabsTrigger value="artifacts">{t('artifacts')}</TabsTrigger>
          )}
        </TabsList>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="ms-auto self-center"
          onClick={onClose}
          aria-label={t('close')}
          title={t('close')}
        >
          <X aria-hidden="true" className="size-icon-sm" />
        </Button>
      </div>
      <TabsContent
        ref={sources}
        value="sources"
        forceMount
        className={BODY}
        data-evidence-body
      >
        {reference && (
          <EvidenceSourceDetail
            chunk={reference.chunk}
            references={reference.references}
            cited={reference.cited}
            onSelectChunk={onSelectChunk}
          />
        )}
      </TabsContent>
      <TabsContent
        value="chunks"
        forceMount
        className={BODY}
        data-evidence-body
      >
        {reference && (
          <EvidenceChunkList
            references={reference.references}
            cited={reference.cited}
            selected={reference.chunk}
            onSelect={(chunk) => {
              onSelectChunk(chunk)
              onTabChange('sources')
            }}
          />
        )}
      </TabsContent>
      <TabsContent
        value="artifacts"
        forceMount
        className="mt-0 min-h-0 flex-1 data-[state=inactive]:hidden"
      >
        {artifact && (
          <Suspense
            fallback={
              <output className="block p-space-md text-sm text-fg-muted">
                {t('artifactLoading')}
              </output>
            }
          >
            <ArtifactDetailPanel
              key={artifact.id}
              artifact={artifact}
              scopeKey={scopeKey}
              onClose={onClose}
              onStateChange={onArtifactStateChange}
            />
          </Suspense>
        )}
      </TabsContent>
    </Tabs>
  )
}

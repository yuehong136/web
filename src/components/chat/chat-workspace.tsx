import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { AiWorkspace } from '@/components/layout/ai-workspace'
import { useTypedTranslation } from '@/locales/use-typed-translation'
import { useAuthStore } from '@/stores/auth'
import type { ArtifactRef } from '@/lib/ai-workspace/contracts'
import type { ReferenceChunk } from '@/utils/reference-replacer'
import { isArtifactUrl } from '@/lib/agent/artifact-url'
import {
  ActiveCitationContext,
  ChatWorkspaceContext,
  type EvidenceOptions,
} from '@/components/chat/chat-workspace-context'
import { sameArtifactIdentity } from '@/components/chat/artifact-identity'
import { getReturnFocusTargets } from '@/components/chat/use-return-focus'
import {
  EvidencePanel,
  preloadOriginal,
  type EvidenceSelection,
  type EvidenceTab,
  type OriginalView,
} from '@/components/chat/evidence-panel'
import { getOriginalSource } from '@/components/chat/reference-meta'

interface Selection {
  scope: string
  open: boolean
  tab: EvidenceTab
  reference?: EvidenceSelection
  original?: OriginalView
  artifact?: ArtifactRef
  returnFocusTargets?: readonly HTMLElement[]
}
const emptySelection = (scope: string): Selection => ({
  scope,
  open: false,
  tab: 'sources',
})

export interface ChatWorkspaceProps {
  scopeKey: string
  /** Limits the next questions to one document, where the page can do that. */
  onAskDocument?: (chunk: ReferenceChunk) => void
  children: ReactNode
}

/** Resource UI state is local to the mounted identity/thread, never persisted. */
export function ChatWorkspace({
  scopeKey,
  onAskDocument,
  children,
}: ChatWorkspaceProps) {
  const { t } = useTypedTranslation('chat.aiWorkspace')
  const [epoch, setEpoch] = useState(0)
  useEffect(
    () =>
      useAuthStore.subscribe((next, previous) => {
        if (!sameArtifactIdentity(next, previous))
          setEpoch((value) => value + 1)
      }),
    [],
  )
  const [scope, setScope] = useState({ key: scopeKey, generation: 0 })
  let generation = scope.generation
  if (scope.key !== scopeKey) {
    generation++
    setScope({ key: scopeKey, generation })
  }
  const resourceScope = `${scopeKey}:${generation}:${epoch}`
  const currentScope = useRef<string | null>(resourceScope)
  useLayoutEffect(() => {
    currentScope.current = resourceScope
    return () => {
      currentScope.current = null
    }
  }, [resourceScope])
  const [selection, setSelection] = useState(() =>
    emptySelection(resourceScope),
  )
  const visible =
    selection.scope === resourceScope
      ? selection
      : emptySelection(resourceScope)
  if (selection.scope !== resourceScope) setSelection(visible)
  const close = useCallback((open: boolean) => {
    if (!open) setSelection((previous) => ({ ...previous, open: false }))
  }, [])
  const viewReference = useCallback(
    (
      chunk: ReferenceChunk,
      references: ReferenceChunk[],
      messageId?: string,
      options?: EvidenceOptions,
    ) => {
      if (currentScope.current !== resourceScope) return
      const candidates = getReturnFocusTargets()
      const origin = candidates.some((element) =>
        element.closest('[data-workspace-main]'),
      )
        ? candidates
        : undefined
      setSelection((previous) => ({
        ...previous,
        scope: resourceScope,
        open: true,
        tab: options?.view === 'chunks' ? 'chunks' : 'sources',
        original:
          options?.view === 'original' &&
          getOriginalSource(chunk)?.kind === 'document'
            ? 'answer'
            : undefined,
        reference: {
          chunk,
          references,
          messageId,
          cited:
            options?.cited !== undefined
              ? options.cited
              : previous.reference?.references === references
                ? previous.reference.cited
                : undefined,
        },
        returnFocusTargets: origin ?? previous.returnFocusTargets,
      }))
    },
    [resourceScope],
  )
  const updateReferences = useCallback(
    (
      messageId: string,
      references: ReferenceChunk[],
      cited: ReferenceChunk[] | null,
    ) =>
      setSelection((previous) => {
        const open = previous.reference
        if (open?.messageId !== messageId || open.references === references)
          return previous
        const chunk = references.find(({ id }) => id === open.chunk.id)
        return {
          ...previous,
          reference: { ...open, references, cited, chunk: chunk ?? open.chunk },
        }
      }),
    [],
  )
  const viewArtifact = useCallback(
    (artifact: ArtifactRef) => {
      if (
        currentScope.current !== resourceScope ||
        !artifact.messageId ||
        !isArtifactUrl(artifact.url)
      )
        return
      const candidates = getReturnFocusTargets()
      const origin = candidates.some((element) =>
        element.closest('[data-workspace-main]'),
      )
        ? candidates
        : undefined
      setSelection((previous) => ({
        ...previous,
        scope: resourceScope,
        open: true,
        tab: 'artifacts',
        artifact:
          previous.artifact?.id === artifact.id ? previous.artifact : artifact,
        returnFocusTargets: origin ?? previous.returnFocusTargets,
      }))
    },
    [resourceScope],
  )
  const updateArtifactState = useCallback(
    (id: string, state: ArtifactRef['state'], mediaType?: string) => {
      setSelection((previous) => {
        if (
          previous.scope !== resourceScope ||
          previous.artifact?.id !== id ||
          (previous.artifact.state === state &&
            previous.artifact.mediaType === mediaType)
        )
          return previous
        return {
          ...previous,
          artifact: { ...previous.artifact, state, mediaType },
        }
      })
    },
    [resourceScope],
  )
  const clearMessage = useCallback((messageId: string) => {
    setSelection((previous) =>
      previous.reference?.messageId === messageId ||
      previous.artifact?.messageId === messageId
        ? emptySelection(previous.scope)
        : previous,
    )
  }, [])
  const actions = useMemo(
    () => ({
      clearMessage,
      viewReference,
      updateReferences,
      viewArtifact,
      prepareOriginal: preloadOriginal,
      selectedArtifact: visible.artifact,
    }),
    [
      clearMessage,
      viewReference,
      updateReferences,
      viewArtifact,
      visible.artifact,
    ],
  )
  const setTab = (tab: EvidenceTab) =>
    setSelection((previous) => ({ ...previous, tab }))
  const selectChunk = (chunk: ReferenceChunk) =>
    setSelection((previous) =>
      previous.reference
        ? { ...previous, reference: { ...previous.reference, chunk } }
        : previous,
    )
  return (
    <ChatWorkspaceContext value={actions}>
      <AiWorkspace
        scopeKey={resourceScope}
        open={visible.open}
        onOpenChange={close}
        returnFocusTargets={visible.returnFocusTargets}
        detailTitle={t(visible.tab === 'sources' ? 'original' : visible.tab)}
        resizeLabel={t('resize')}
        phoneSheetSide="bottom"
        detail={
          visible.open ? (
            <EvidencePanel
              tab={visible.tab}
              returnFocusTargets={visible.returnFocusTargets}
              onTabChange={setTab}
              reference={visible.reference}
              original={visible.original}
              onOriginalChange={(original) =>
                setSelection((previous) => ({ ...previous, original }))
              }
              onAskDocument={onAskDocument}
              artifact={visible.artifact}
              scopeKey={resourceScope}
              onSelectChunk={selectChunk}
              onArtifactStateChange={updateArtifactState}
              onClose={() => close(false)}
            />
          ) : null
        }
      >
        <ActiveCitationContext
          value={
            visible.open && visible.tab === 'sources'
              ? visible.reference?.chunk
              : undefined
          }
        >
          {children}
        </ActiveCitationContext>
      </AiWorkspace>
    </ChatWorkspaceContext>
  )
}

import { useInRouterContext } from 'react-router-dom'
import { useContext, useEffect, useRef, type RefObject } from 'react'
import { Image as ImageIcon } from 'lucide-react'
import { OpenImageComposer } from '@/pages/home/utils/chat-images'
import {
  COMPOSER_PILL,
  COMPOSER_PILL_IDLE,
} from '@/components/patterns/chat/composer-pill'
import { Skeleton } from '@/components/ui/skeleton'
import { hasKnowledgeSearch } from '@/lib/chat/retrieval-depth'
import type { ChatComposerRef } from '@/components/chat/chat-composer'
import { useTranslation } from 'react-i18next'
import { useHomeStore } from '@/stores/home'
import { useFetchMyLLMs } from '@/hooks/use-llm-request'
import { ChatInputBox } from './ChatInputBox'
import { lazyPanel } from '@/components/ui/lazy-panel'
import { HomeMethodsContext } from '../hooks/use-home-methods'
import { useAtTrigger } from '../hooks/useAtTrigger'
import { useStartingModel } from '../hooks/use-starting-model'
import type { DialogApp } from '@/types/api'
import type { MCPServer } from '@/types/mcp'
import { useAuthStore } from '@/stores/auth'
import { createContextManifest } from '@/lib/ai-workspace/contracts'
import {
  draftContextFiles,
  getHomeContextResources,
} from '@/pages/home/utils/home-context'
import { fileKindOf } from '@/components/patterns/file-kind-tile'
import { useHomeAttachmentsContext } from '../hooks/use-home-attachments'
import {
  HomeAttachmentHint,
  HomeAttachmentPill,
  HomeAttachmentTray,
} from './home-attachments'

// Loading either tool must leave the composer, draft and popover anchor in place.
const HomeTrialReturn = lazyPanel(async () => ({
  default: (await import('./home-methods')).HomeTrialReturn,
}))
const MethodPill = lazyPanel(async () => ({
  default: (await import('./home-method-pill')).MethodPill,
}))
const ChosenMethods = lazyPanel(async () => ({
  default: (await import('./home-methods')).ChosenMethods,
}))
const SkillPanel = lazyPanel(async () => ({
  default: (await import('./SkillPanel')).SkillPanel,
}))
// Ordinary model conversations do not need the knowledge-search picker.
const RetrievalDepthSelect = lazyPanel(
  async () => ({
    default: (await import('@/components/chat/retrieval-depth-select'))
      .RetrievalDepthSelect,
  }),
  <Skeleton className="h-[var(--control-height-sm)] w-24 rounded-radius-full" />,
)
const McpRunOptions = lazyPanel(async () => ({
  default: (await import('./mcp-run-options')).McpRunOptions,
}))

export type HomeComposerRequest =
  { phase: 'idle' | 'preparing' } | { phase: 'running'; stop: () => void }
interface HomeComposerProps {
  value: string
  onChange: (value: string) => void
  /** The passage of an answer the question is about. */
  quote?: string
  onQuoteChange?: (quote: string) => void
  onSend: () => void
  /** Takes the draft while an answer runs; sent once it is complete. */
  onQueue?: (text: string) => void
  request: HomeComposerRequest
  /** 选中会话的历史载入中：只禁用发送，草稿与范围选择照常 */
  sendBlocked?: boolean
  placement: 'welcome' | 'conversation'
  inputRef?: RefObject<ChatComposerRef | null>
}

/** Both entry states use the same selection and model controls. Drafts stay above this component. */
export function HomeComposer({
  value,
  onChange,
  quote = '',
  onQuoteChange,
  onSend,
  onQueue,
  request,
  sendBlocked = false,
  placement,
  inputRef,
}: HomeComposerProps) {
  const { t } = useTranslation()
  const user = useAuthStore((state) => state.user)
  const openImage = useContext(OpenImageComposer)
  const methods = useContext(HomeMethodsContext)
  const routed = useInRouterContext()
  const ownInput = useRef<ChatComposerRef>(null)
  const sender = inputRef ?? ownInput
  const atButtonRef = useRef<HTMLButtonElement>(null)
  const {
    myLLMs,
    isLoading: modelsLoading,
    isPending: modelsPending,
    isError: modelsError,
    refetch: retryModels,
  } = useFetchMyLLMs()
  const startingModel = useStartingModel()
  const {
    selectedMCPIds,
    selectedMCPServers,
    selectedAppIds,
    selectedApps,
    retrievalDepth,
    setRetrievalDepth,
    selectedModelId,
    selectedConversationId,
    selectApp,
    selectConversation,
    removeApp,
    selectSkill,
    removeSkill,
    setSelectedModelId,
    startNewConversation,
  } = useHomeStore()
  const locked = request.phase !== 'idle'
  const {
    skillPanelOpen,
    setSkillPanelOpen,
    handleInputChange: handleAtInput,
    removeAtSymbol,
    finalFocus,
  } = useAtTrigger(sender, locked)
  // Reopening a thread, saved or of this visit, replaces the welcome composer.
  // Its popup or card can no longer restore focus, and the docked composer may
  // only mount after a lazy import. On a phone this would bring up the keyboard.
  useEffect(() => {
    if (
      placement === 'conversation' &&
      document.activeElement === document.body &&
      !window.matchMedia?.('(pointer: coarse)').matches
    )
      sender.current?.focus()
  }, [placement, selectedConversationId, sender])
  // Model and MCP turns take files; app turns have no attachment contract.
  const shared = useHomeAttachmentsContext()
  const tray = shared?.enabled ? shared : null
  const trayStatus = Boolean(
    tray && (tray.uploading || tray.hasError || tray.readyCount > 0),
  )
  const needsVision = tray?.files.some((file) => {
    if (file.status === 'error') return false
    const type = file.response?.mime_type || file.type
    return type && type !== 'application/octet-stream'
      ? type.startsWith('image/')
      : fileKindOf(file.name) === 'image'
  })
  const contextManifest = createContextManifest({
    scope: {
      identity: `${user?.id ?? ''}:${user?.tenant_id ?? ''}`,
      threadId: selectedConversationId ?? 'home:draft',
    },
    messageId: 'draft',
    stage: 'selected',
    resources: getHomeContextResources({
      modelProviders: myLLMs,
      selectedApp: selectedApps[0],
      selectedModelId,
      selectedMCPIds,
      selectedMCPServers,
      files: tray ? draftContextFiles(tray.files) : [],
    }),
  })
  useEffect(() => {
    if (!selectedApps.length && !selectedModelId && startingModel)
      setSelectedModelId(startingModel)
  }, [selectedApps, selectedModelId, setSelectedModelId, startingModel])
  const change = (next: string) => {
    const cursor = sender.current?.inputElement?.selectionStart ?? next.length
    handleAtInput(next, value, cursor)
    onChange(next)
  }
  const cleanAt = () => {
    const next = removeAtSymbol(value)
    if (next !== value) onChange(next)
  }
  const chooseSkill = (server: MCPServer) => {
    if (!locked) {
      cleanAt()
      selectSkill(server)
    }
  }
  const chooseApp = (app: DialogApp, conversationId?: string | null) => {
    if (!locked) {
      cleanAt()
      if (hasKnowledgeSearch(app)) void RetrievalDepthSelect.preload()
      // selectApp toggles the active app off. Its history changes only the thread.
      if (conversationId && selectedAppIds.includes(app.id)) {
        selectConversation(conversationId)
      } else {
        selectApp(app, conversationId)
      }
      setSkillPanelOpen(false)
    }
  }
  // The queue holds text: files and tools would have to be chosen anew.
  const queueBlocked = tray?.files.length
    ? t('chat.queue.files')
    : methods?.choices.length || selectedMCPIds.length
      ? t('home.queue.tools')
      : undefined
  const queues =
    Boolean(onQueue) && !queueBlocked && request.phase === 'running'
  return (
    <ChatInputBox
      inputRef={sender}
      inputValue={value}
      transcriptionScope={
        user?.id
          ? JSON.stringify([
              user.id,
              user.tenant_id,
              selectedAppIds,
              selectedConversationId,
            ])
          : undefined
      }
      quote={quote}
      onQuoteChange={onQuoteChange}
      onInputChange={change}
      onSend={onSend}
      onStop={request.phase === 'running' ? request.stop : undefined}
      onQueue={onQueue}
      queueBlocked={queueBlocked}
      isStreaming={request.phase === 'running'}
      scopeLocked={locked}
      sendBlocked={sendBlocked || Boolean(tray?.uploading || tray?.hasError)}
      sendBlockedReason={
        tray?.uploading ? t('home.attachments.waitForUploads') : undefined
      }
      leadingAddons={
        <>
          {hasKnowledgeSearch(selectedApps[0]) && (
            <RetrievalDepthSelect
              value={retrievalDepth}
              onChange={setRetrievalDepth}
              disabled={sendBlocked && !queues}
            />
          )}
          {tray && <HomeAttachmentPill attachments={tray} disabled={locked} />}
          {methods && !selectedApps.length && (
            <MethodPill desk={methods} disabled={locked} />
          )}

          <button
            type="button"
            disabled={!openImage || locked || sendBlocked}
            className={`${COMPOSER_PILL} ${COMPOSER_PILL_IDLE} sm:px-space-sm`}
            title={t('home.images.title')}
            aria-label={t('home.images.title')}
            onClick={() => openImage?.({})}
          >
            <ImageIcon aria-hidden="true" />
            <span className="hidden sm:inline">{t('home.images.short')}</span>
          </button>
          {!selectedApps.length && selectedMCPServers.length > 0 && (
            <McpRunOptions disabled={locked} />
          )}
        </>
      }
      attachments={
        tray?.open ||
        methods?.choices.length ||
        (methods &&
          routed &&
          new URLSearchParams(window.location.search).has('trial')) ? (
          <>
            {methods && routed && <HomeTrialReturn />}
            {tray?.open && <HomeAttachmentTray attachments={tray} />}
            {methods && methods.choices.length > 0 && (
              <ChosenMethods desk={methods} disabled={locked} />
            )}
          </>
        ) : undefined
      }
      onPasteFile={tray ? tray.addPasted : undefined}
      hint={
        tray && trayStatus ? (
          <HomeAttachmentHint attachments={tray} />
        ) : placement === 'welcome' && !value && !locked ? (
          false
        ) : undefined
      }
      placeholder={t(
        quote
          ? 'chat.quote.placeholder'
          : placement === 'welcome'
            ? 'home.input.welcomePlaceholder'
            : queues
              ? 'chat.queue.placeholder'
              : 'home.input.chatPlaceholder',
      )}
      selectedMCPServers={selectedMCPServers}
      selectedApps={selectedApps}
      onRemoveSkill={removeSkill}
      onRemoveApp={removeApp}
      onRemoveFile={tray?.remove}
      isSkillPanelOpen={skillPanelOpen}
      onSkillPanelToggle={setSkillPanelOpen}
      skillPanelRef={atButtonRef}
      skillPanelFinalFocus={finalFocus}
      skillPanelContent={
        skillPanelOpen && (
          <SkillPanel
            onClose={() => setSkillPanelOpen(false)}
            onSelectSkill={chooseSkill}
            onSelectApp={chooseApp}
            onStartNewConversation={() => {
              if (!locked) {
                cleanAt()
                startNewConversation()
                setSkillPanelOpen(false)
              }
            }}
            selectedSkillIds={selectedMCPIds}
            selectedAppIds={selectedAppIds}
            selectedConversationId={selectedConversationId}
          />
        )
      }
      models={myLLMs}
      selectedModelId={
        selectedApps[0] ? selectedApps[0].llm_id || '' : selectedModelId
      }
      onModelSelect={(id) => setSelectedModelId(id || '')}
      modelsLoading={modelsLoading || modelsPending}
      modelsError={modelsError ? t('common.modelPicker.loadFailed') : undefined}
      onRetryModels={retryModels}
      isModelLocked={selectedAppIds.length > 0}
      modelTask={{
        tools: !selectedApps.length && selectedMCPIds.length > 0,
        vision: Boolean(needsVision),
      }}
      variant={placement === 'welcome' ? 'welcome' : 'chat'}
      // The model picker already names the model. Show a separate scope
      // disclosure when an app, inherited sources, files or tools add context.
      contextManifest={
        contextManifest.resources.some((resource) => resource.kind !== 'model')
          ? contextManifest
          : undefined
      }
    />
  )
}

import { useNavigate } from 'react-router'
import { useContext, useEffect, useRef, type RefObject } from 'react'
import { Image as ImageIcon } from 'lucide-react'
import { OpenImageComposer } from '@/pages/home/utils/chat-images'
import {
  COMPOSER_PILL,
  COMPOSER_PILL_IDLE,
} from '@/components/patterns/chat/composer-pill'
import { Skeleton } from '@/components/ui/skeleton'
import {
  DepthPreference,
  hasKnowledgeSearch,
  requestedDepth,
} from '@/lib/chat/retrieval-depth'
import type { ChatComposerRef } from '@/components/chat/chat-composer'
import { useAtTrigger } from '@/components/chat/use-at-trigger'
import { useComposerShortcut } from '@/components/chat/use-composer-shortcut'
import { DocumentScopeContext } from '@/lib/chat/document-scope'
import { useTranslation } from 'react-i18next'
import { ROUTES } from '@/constants'
import { useNewChat } from '@/hooks/use-home-conversation'
import { conversationPath } from '@/lib/conversation-address'
import { useHomeStore } from '@/stores/home'
import { useFetchMyLLMs } from '@/hooks/use-llm-request'
import { ChatInputBox } from './ChatInputBox'
import { lazyPanel } from '@/components/ui/lazy-panel'
import { HomeMethodsContext } from '../hooks/use-home-methods'
import { useHomeSelection } from '../hooks/use-home-selection'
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
const ThinkingSelect = lazyPanel(async () => ({
  default: (await import('@/components/chat/thinking-select')).ThinkingSelect,
}))
const RetrievalDepthSelect = lazyPanel(
  async () => ({
    default: (await import('@/components/chat/retrieval-depth-select'))
      .RetrievalDepthSelect,
  }),
  <Skeleton className="h-[var(--control-height-sm)] w-24 rounded-radius-full" />,
)
const DocumentScopePicker = lazyPanel(
  async () => ({
    default: (await import('@/components/chat/document-scope-picker'))
      .DocumentScopePicker,
  }),
  <Skeleton className="h-[var(--control-height-sm)] w-[var(--control-height-sm)] rounded-radius-full sm:w-28" />,
)
const HomeMentions = lazyPanel(async () => ({
  default: (await import('./home-mentions')).HomeMentions,
}))
const DocumentScopeChips = lazyPanel(async () => ({
  default: (await import('@/components/chat/document-scope-chips'))
    .DocumentScopeChips,
}))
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
  const preference = useContext(DepthPreference)
  const openImage = useContext(OpenImageComposer)
  const methods = useContext(HomeMethodsContext)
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
    selectedMCPIds: chosenMCPIds,
    retrievalDepth,
    setRetrievalDepth,
    thinkingMode,
    setThinkingMode,
    selectApp,
    removeApp,
    selectSkill,
    removeSkill,
    setSelectedModelId,
  } = useHomeStore()
  const {
    appId,
    app,
    apps,
    conversationId,
    mcpIds: selectedMCPIds,
    mcpServers: selectedMCPServers,
    modelId: selectedModelId,
  } = useHomeSelection()
  const navigate = useNavigate()
  const startNewChat = useNewChat()
  const locked = request.phase !== 'idle'
  const {
    open: skillPanelOpen,
    setOpen: setSkillPanelOpen,
    handleInputChange: handleAtInput,
    removeAtSymbol,
    finalFocus,
  } = useAtTrigger(sender, locked)
  // With an app that searches datasets, an @ in the draft can also name one of
  // its documents.
  const documents = useContext(DocumentScopeContext)
  const queuing = Boolean(onQueue) && request.phase === 'running'
  const scopeLocked = !documents || (sendBlocked && !queuing)
  const documentAt = useAtTrigger(sender, scopeLocked)
  useComposerShortcut(sender)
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
  }, [placement, conversationId, sender])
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
      threadId: conversationId ?? 'home:draft',
    },
    messageId: 'draft',
    stage: 'selected',
    resources: getHomeContextResources({
      modelProviders: myLLMs,
      selectedApp: app,
      selectedModelId,
      selectedMCPIds,
      selectedMCPServers,
      files: tray ? draftContextFiles(tray.files) : [],
    }),
  })
  useEffect(() => {
    if (!appId && !selectedModelId && startingModel)
      setSelectedModelId(startingModel)
  }, [appId, selectedModelId, setSelectedModelId, startingModel])
  const change = (next: string) => {
    const cursor = sender.current?.inputElement?.selectionStart ?? next.length
    if (documents) documentAt.handleInputChange(next, value, cursor)
    else handleAtInput(next, value, cursor)
    onChange(next)
  }
  const cleanAt = () => {
    const next = removeAtSymbol(value)
    if (next !== value) onChange(next)
  }
  // A conversation keeps its app. Anything else chosen here is for a new one.
  const leaveConversation = () => {
    if (conversationId) navigate(ROUTES.HOME)
  }
  const leaveApp = () => {
    removeApp()
    leaveConversation()
  }
  const chooseSkill = (server: MCPServer) => {
    if (!locked) {
      cleanAt()
      // One chosen before the conversation was opened is not taken back.
      if (!conversationId || !chosenMCPIds.includes(server.id))
        selectSkill(server)
      leaveConversation()
    }
  }
  const chooseApp = (chosen: DialogApp, thread?: string | null) => {
    if (!locked) {
      cleanAt()
      void ThinkingSelect.preload()
      if (hasKnowledgeSearch(chosen)) {
        void RetrievalDepthSelect.preload()
        void DocumentScopePicker.preload()
      }
      if (thread) navigate(conversationPath(ROUTES.HOME, chosen.id, thread))
      else if (chosen.id === appId) leaveApp()
      else {
        selectApp(chosen)
        leaveConversation()
      }
      setSkillPanelOpen(false)
    }
  }
  // The list goes with the app that had the documents, and the focus with it.
  const mention =
    <Target,>(choose: (target: Target) => void) =>
    (target: Target) => {
      choose(target)
      sender.current?.focus()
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
          ? JSON.stringify([user.id, user.tenant_id, appId, conversationId])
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
          {documents && (
            <DocumentScopePicker
              scope={documents}
              trigger={documentAt}
              disabled={scopeLocked}
              side={placement === 'welcome' ? 'bottom' : 'top'}
              onChosen={() => {
                const next = documentAt.removeAtSymbol(value)
                if (next !== value) onChange(next)
              }}
              // While an answer runs, only its follow-up can be limited.
              mentions={
                locked
                  ? undefined
                  : {
                      label: t('home.mentions.title'),
                      list: (list) => (
                        <HomeMentions
                          {...list}
                          selectedAppId={appId}
                          selectedSkillIds={selectedMCPIds}
                          onSelectApp={mention(chooseApp)}
                          onSelectSkill={mention(chooseSkill)}
                        />
                      ),
                    }
              }
            />
          )}
          {appId && (
            <ThinkingSelect
              value={thinkingMode}
              onChange={setThinkingMode}
              disabled={sendBlocked && !queues}
            />
          )}
          {hasKnowledgeSearch(app) && (
            <RetrievalDepthSelect
              value={requestedDepth(
                true,
                app?.prompt_config?.reasoning,
                retrievalDepth,
                preference?.value,
              )}
              onChange={(value) => setRetrievalDepth(value ?? null)}
              disabled={sendBlocked && !queues}
            />
          )}
          {tray && <HomeAttachmentPill attachments={tray} disabled={locked} />}
          {methods && !appId && <MethodPill desk={methods} disabled={locked} />}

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
          {!appId && selectedMCPServers.length > 0 && (
            <McpRunOptions disabled={locked} />
          )}
        </>
      }
      attachments={
        tray?.open ||
        methods?.choices.length ||
        (methods &&
          new URLSearchParams(window.location.search).has('trial')) ? (
          <>
            {methods && <HomeTrialReturn />}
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
        ) : documents?.docIds.length ? (
          t('chat.scope.hint', { count: documents.docIds.length })
        ) : placement === 'welcome' && !value && !locked ? (
          false
        ) : undefined
      }
      placeholder={t(
        quote
          ? 'chat.quote.placeholder'
          : placement === 'welcome'
            ? documents
              ? 'chat.scope.placeholder'
              : 'home.input.welcomePlaceholder'
            : queues
              ? 'chat.queue.placeholder'
              : documents
                ? 'chat.scope.followUp'
                : 'home.input.chatPlaceholder',
      )}
      documents={
        documents?.docIds.length ? (
          <DocumentScopeChips scope={documents} disabled={scopeLocked} />
        ) : undefined
      }
      selectedMCPServers={selectedMCPServers}
      selectedApps={apps}
      onRemoveSkill={removeSkill}
      onRemoveApp={leaveApp}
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
                startNewChat()
                setSkillPanelOpen(false)
              }
            }}
            selectedSkillIds={selectedMCPIds}
            selectedAppIds={appId ? [appId] : []}
            selectedConversationId={conversationId}
          />
        )
      }
      models={myLLMs}
      selectedModelId={appId ? app?.llm_id || '' : selectedModelId}
      onModelSelect={(id) => setSelectedModelId(id || '')}
      modelsLoading={modelsLoading || modelsPending}
      modelsError={modelsError ? t('common.modelPicker.loadFailed') : undefined}
      onRetryModels={retryModels}
      isModelLocked={!!appId}
      modelTask={{
        tools: !appId && selectedMCPIds.length > 0,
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

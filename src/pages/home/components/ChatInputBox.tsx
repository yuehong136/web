import type { Ref, RefObject, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ChatComposer,
  type ChatComposerRef,
} from '@/components/chat/chat-composer'
import { ChatModelSelector } from '@/components/chat/ChatModelSelector'
import { ComposerQuote } from '@/components/chat/composer-quote'
import { SelectedTags } from './SelectedTags'
import { InputToolbar } from './InputToolbar'
import type { DialogApp } from '@/types/api'
import type { MCPServer } from '@/types/mcp'
import type { MyLLMProvider } from '@/stores/model'
import type { ContextManifest } from '@/lib/ai-workspace/contracts'
import { lazyPanel } from '@/components/ui/lazy-panel'
import '@/components/patterns/chat/tide-composer.css'

// The first draft has no scope to inspect. The same implementation is warmed
// by the idle conversation preload and shared by submitted answers.
const ContextManifestSummary = lazyPanel(
  async () => ({
    default: (await import('@/components/chat/context-manifest-summary'))
      .ContextManifestSummary,
  }),
  <span
    aria-busy="true"
    className="h-7 w-20 rounded-radius-full bg-fill-muted"
  />,
)

interface ChatInputBoxProps {
  inputValue: string
  transcriptionScope?: string
  onInputChange: (value: string) => void
  quote?: string
  onQuoteChange?: (quote: string) => void
  placeholder?: string
  inputRef?: Ref<ChatComposerRef>
  selectedMCPServers: MCPServer[]
  selectedApps: DialogApp[]
  onRemoveSkill: (id: string) => void
  onRemoveApp: (id: string) => void
  onRemoveFile?: (uid: string) => void
  isSkillPanelOpen: boolean
  onSkillPanelToggle: (open: boolean) => void
  skillPanelFinalFocus?: () => boolean | HTMLElement
  skillPanelRef: RefObject<HTMLButtonElement | null>
  skillPanelContent: ReactNode
  models: MyLLMProvider | null
  selectedModelId: string
  onModelSelect: (id: string | null) => void
  modelsError?: string
  onRetryModels?: () => unknown
  modelsLoading: boolean
  isModelLocked: boolean
  modelTask?: { tools: boolean; vision: boolean }
  onSend: () => void
  onStop?: () => void
  /** Takes the draft while an answer runs; sent once it is complete. */
  onQueue?: (text: string) => void
  /** Why this draft cannot be queued. */
  queueBlocked?: string
  isStreaming?: boolean
  scopeLocked?: boolean
  /** 暂时不接纳发送（如选中会话的历史载入中）：只禁用发送，输入与范围选择照常 */
  sendBlocked?: boolean
  /** Why sending waits (e.g. uploads in progress); shown under the composer. */
  sendBlockedReason?: string
  variant?: 'welcome' | 'chat'
  contextManifest?: ContextManifest
  /** Pills after "+" (attachments, MCP options). */
  leadingAddons?: ReactNode
  /** The documents the question is limited to, beside the app. */
  documents?: ReactNode
  /** The attachment tray above the draft. */
  attachments?: ReactNode
  onPasteFile?: (files: FileList) => void
  /** Status line under the composer; the keyboard hint otherwise. */
  hint?: ReactNode
}

/** Domain controls are slots; the shared composer owns keyboard/submission UI. */
export function ChatInputBox({
  inputValue,
  transcriptionScope,
  onInputChange,
  quote = '',
  onQuoteChange,
  placeholder,
  inputRef,
  selectedMCPServers,
  selectedApps,
  onRemoveSkill,
  onRemoveApp,
  onRemoveFile,
  isSkillPanelOpen,
  onSkillPanelToggle,
  skillPanelRef,
  skillPanelContent,
  skillPanelFinalFocus,
  models,
  selectedModelId,
  onModelSelect,
  modelsLoading,
  modelsError,
  onRetryModels,
  isModelLocked,
  modelTask,
  onSend,
  onStop,
  onQueue,
  queueBlocked,
  isStreaming = false,
  scopeLocked = isStreaming,
  sendBlocked = false,
  sendBlockedReason,
  variant = 'welcome',
  contextManifest,
  leadingAddons,
  documents,
  attachments,
  onPasteFile,
  hint,
}: ChatInputBoxProps) {
  const { t } = useTranslation()
  return (
    <ChatComposer
      resizable
      ref={inputRef}
      // Keep all tool buttons reachable. Only the model name may shrink.
      className="tide-composer [&_.chat-composer-toolbar>div:first-child]:min-w-max"
      value={inputValue}
      transcriptionScope={transcriptionScope}
      onChange={onInputChange}
      onSubmit={onSend}
      placeholder={placeholder ?? t('home.input.welcomePlaceholder')}
      onPasteFile={onPasteFile}
      onQueue={onQueue}
      queueBlocked={queueBlocked}
      state={
        isStreaming && onStop
          ? { kind: 'running', stop: onStop }
          : scopeLocked
            ? { kind: 'blocked', reason: t('chat.composer.preparing') }
            : sendBlocked
              ? { kind: 'blocked', reason: sendBlockedReason }
              : { kind: 'ready' }
      }
      labels={{ stop: t('home.input.stop') }}
      slots={{
        hint,
        quote: onQuoteChange && (
          <ComposerQuote quote={quote} onRemove={() => onQuoteChange('')} />
        ),
        attachments,
        context:
          selectedMCPServers.length ||
          selectedApps.length ||
          contextManifest ? (
            <div className="flex min-w-0 flex-wrap items-center gap-space-xs">
              <SelectedTags
                selectedMCPServers={selectedMCPServers}
                selectedApps={selectedApps}
                onRemoveSkill={onRemoveSkill}
                onRemoveApp={onRemoveApp}
                disabled={scopeLocked}
              />
              {contextManifest && (
                <ContextManifestSummary
                  manifest={contextManifest}
                  onRemove={
                    scopeLocked
                      ? undefined
                      : (resource) => {
                          if (resource.kind === 'app') onRemoveApp(resource.id)
                          if (resource.kind === 'tool')
                            onRemoveSkill(resource.id)
                          if (resource.kind === 'file')
                            onRemoveFile?.(resource.id)
                        }
                  }
                />
              )}
              {documents}
            </div>
          ) : undefined,
        leading: (
          <>
            <InputToolbar
              isSkillPanelOpen={isSkillPanelOpen}
              hasSelectedItems={
                selectedMCPServers.length > 0 || selectedApps.length > 0
              }
              disabled={scopeLocked}
              onAtClick={onSkillPanelToggle}
              atButtonRef={skillPanelRef}
              panel={skillPanelContent}
              panelSide={variant === 'welcome' ? 'bottom' : 'top'}
              panelFinalFocus={skillPanelFinalFocus}
              size="compact"
            />
            {leadingAddons}
          </>
        ),
        configuration: (
          <ChatModelSelector
            models={models || {}}
            selectedModelName={selectedModelId}
            onSelect={(name) => onModelSelect(name || '')}
            loading={modelsLoading}
            error={modelsError}
            onRetry={onRetryModels}
            variant="minimal"
            dropdownDirection={variant === 'welcome' ? 'down' : 'up'}
            triggerClassName="h-[var(--control-height-sm)] bg-transparent"
            disabled={scopeLocked || isModelLocked}
            lockedByApp={isModelLocked}
            task={modelTask}
          />
        ),
      }}
    />
  )
}

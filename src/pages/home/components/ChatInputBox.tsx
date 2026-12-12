import type { Ref, RefObject, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ChatComposer,
  type ChatComposerRef,
} from '@/components/chat/chat-composer'
import { ChatModelSelector } from '@/components/chat/ChatModelSelector'
import { SelectedTags } from './SelectedTags'
import { InputToolbar } from './InputToolbar'
import type { DialogApp } from '@/types/api'
import type { MCPServer } from '@/types/mcp'
import type { MyLLMProvider } from '@/stores/model'
import type { ContextManifest } from '@/lib/ai-workspace/contracts'
import { ContextManifestSummary } from '@/components/chat/context-manifest-summary'
import '@/components/patterns/chat/tide-composer.css'

interface ChatInputBoxProps {
  inputValue: string
  onInputChange: (value: string) => void
  placeholder?: string
  inputRef?: Ref<ChatComposerRef>
  selectedMCPServers: MCPServer[]
  selectedApps: DialogApp[]
  onRemoveSkill: (id: string) => void
  onRemoveApp: (id: string) => void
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
  onSend: () => void
  onStop?: () => void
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
  /** The attachment tray above the draft. */
  attachments?: ReactNode
  onPasteFile?: (files: FileList) => void
  /** Status line under the composer; the keyboard hint otherwise. */
  hint?: ReactNode
}

/** Domain controls are slots; the shared composer owns keyboard/submission UI. */
export function ChatInputBox({
  inputValue,
  onInputChange,
  placeholder,
  inputRef,
  selectedMCPServers,
  selectedApps,
  onRemoveSkill,
  onRemoveApp,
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
  onSend,
  onStop,
  isStreaming = false,
  scopeLocked = isStreaming,
  sendBlocked = false,
  sendBlockedReason,
  variant = 'welcome',
  contextManifest,
  leadingAddons,
  attachments,
  onPasteFile,
  hint,
}: ChatInputBoxProps) {
  const { t } = useTranslation()
  return (
    <ChatComposer
      ref={inputRef}
      className="tide-composer"
      value={inputValue}
      onChange={onInputChange}
      onSubmit={onSend}
      placeholder={placeholder ?? t('home.input.welcomePlaceholder')}
      onPasteFile={onPasteFile}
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
                <ContextManifestSummary manifest={contextManifest} />
              )}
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
          />
        ),
      }}
    />
  )
}

import { useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { StudioPageTemplate } from '@/components/page-templates'
import { PageErrorState, PageLoadingState } from '@/components/patterns'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { useLeaveGuard } from '@/hooks/use-leave-guard'
import { ConfigPane } from './components/config-pane'
import { EditAppDialog } from './components/edit-app-dialog'
import { EditorHeader } from './components/editor-header'
import {
  EditorWorkspace,
  type EditorFocus,
} from './components/editor-workspace'
import { KnowledgeDialog } from './components/knowledge-dialog'
import { PreviewPane } from './components/preview-pane'
import { VariableDialog } from './components/variable-dialog'
import { useCreateAppPage } from './hooks/use-create-app-page'

export function CreateAppPage() {
  const [params] = useSearchParams()
  const id = params.get('dialog_id') || params.get('id')
  // A create that acquires its first ID is still the same draft. A different
  // saved app needs a fresh form, preview, modal state and pending save.
  const [scope, setScope] = useState({ id, epoch: 0 })
  if (scope.id !== id)
    setScope({ id, epoch: scope.epoch + (scope.id === null ? 0 : 1) })
  return <StudioEditor key={scope.epoch} />
}

function StudioEditor() {
  const navigate = useNavigate()
  const { t } = useTranslation()
  const controller = useCreateAppPage()
  const [focus, setFocus] = useState<EditorFocus>('split')
  const focusOrigin = useRef<HTMLElement | null>(null)
  const variableTriggerRef = useRef<HTMLButtonElement>(null)
  const toggleFocus = (pane: 'edit' | 'preview') => {
    if (focus === pane) {
      setFocus('split')
      requestAnimationFrame(() => focusOrigin.current?.focus())
    } else {
      focusOrigin.current = document.activeElement as HTMLElement | null
      setFocus(pane)
    }
  }
  const bindings = {
    config: controller.config,
    onChange: controller.handleConfigChange,
  }
  const disabled = controller.initialLoading || controller.initialError
  // Until a saved app has loaded there is nothing to lose.
  const leaving = useLeaveGuard(!disabled && controller.isDirty)
  const status = controller.saving
    ? 'saving'
    : controller.saveStatus === 'failed' ||
        controller.saveStatus === 'unconfirmed'
      ? controller.saveStatus
      : controller.isDirty
        ? 'unsaved'
        : 'saved'
  return (
    <>
      <StudioPageTemplate
        toolbar={
          <EditorHeader
            config={controller.config}
            avatarSeed={controller.dialogId ?? undefined}
            saving={controller.saving}
            status={status}
            disabled={disabled}
            onEdit={controller.handleEditApp}
            onSave={controller.handleSave}
            onBack={() => navigate('/studio')}
          />
        }
      >
        {controller.initialLoading ? (
          <PageLoadingState title={t('studio.editor.loading')} description="" />
        ) : controller.initialError ? (
          <PageErrorState
            title={t('studio.editor.loadFailed')}
            description={t('studio.editor.loadFailedDescription')}
            retryLabel={t('studio.editor.retryLoad')}
            onRetry={() => {
              void controller.retryLoad()
            }}
          />
        ) : (
          <EditorWorkspace
            focus={focus}
            editor={
              <ConfigPane
                prompt={{
                  ...bindings,
                  theme: controller.currentTheme,
                  focused: focus === 'edit',
                  onFocus: () => toggleFocus('edit'),
                  onAddVariable: (trigger) => {
                    variableTriggerRef.current = trigger
                    controller.setShowVariableModal(true)
                  },
                  onRemoveVariable: controller.handleRemoveVariable,
                  onInsertKnowledge:
                    controller.handleInsertKnowledgePlaceholder,
                }}
                knowledge={{
                  ...bindings,
                  knowledgeBases: controller.knowledgeBases,
                  rerankModels: controller.rerankModels,
                  modelsLoading: controller.modelsLoading,
                  modelsError: controller.modelsError,
                  onAdd: controller.handleOpenKnowledgeModal,
                  onRemove: controller.handleRemoveKnowledgeBase,
                }}
                model={{
                  ...bindings,
                  models: controller.chatModels,
                  loading: controller.modelsLoading,
                  error: controller.modelsError,
                  preset: controller.currentPreset,
                  onPresetChange: controller.handlePresetChange,
                  onSettingChange: controller.handleLLMSettingChange,
                }}
                experience={bindings}
              />
            }
            preview={
              <PreviewPane
                savedConfig={controller.savedConfig}
                isDirty={controller.isDirty}
                previewStale={controller.previewStale}
                requiredVariables={controller.requiredVariables}
                saving={controller.saving}
                transcript={controller.transcript}
                draft={controller.draft}
                isStreaming={controller.isStreaming}
                status={controller.status}
                runDetails={controller.runDetails}
                handleSendPreviewMessage={controller.handleSendPreviewMessage}
                handleStopOutput={controller.handleStopOutput}
                handleRetryPreview={controller.handleRetryPreview}
                handleSaveAndPreview={controller.handleSaveAndPreview}
                focused={focus === 'preview'}
                onFocus={() => toggleFocus('preview')}
                onReset={() => controller.handleResetPreview()}
              />
            }
          />
        )}
      </StudioPageTemplate>
      <ConfirmDialog
        open={leaving.held}
        onOpenChange={(open) => {
          if (!open) leaving.stay()
        }}
        onConfirm={leaving.leave}
        title={t('studio.editor.leaveTitle')}
        description={t('studio.editor.leaveDescription')}
        cancelLabel={t('studio.editor.leaveStay')}
        confirmLabel={t('studio.editor.leaveDiscard')}
        variant="destructive"
      />
      <EditAppDialog controller={controller} />
      <KnowledgeDialog controller={controller} />
      <VariableDialog
        controller={controller}
        returnFocusRef={variableTriggerRef}
      />
    </>
  )
}

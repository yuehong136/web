import { APIError } from '@/api/client'
import { checkDatasetEmbedding } from '@/api/knowledge-embedding'
import { toast } from '@/lib/toast'
import { useConsumedSearchFlag } from '@/hooks/use-consumed-search-flag'

import React from 'react'
import { useTranslation } from 'react-i18next'
import { useParams, useNavigate } from 'react-router-dom'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Button } from '@/components/ui/button'
import { useBuiltinParsers } from '@/hooks/use-builtin-parsers'
import {
  useFetchKnowledgeDetail,
  useUpdateKnowledge,
} from '@/hooks/use-knowledge-request'
import { useFetchMyLLMs } from '@/hooks/use-llm-request'
import { ROUTES } from '@/constants'
import {
  createKnowledgeSettingsFormSchema,
  getDefaultFormValues,
  type KnowledgeSettingsFormData,
} from '@/types/knowledge-form'
import { Form } from '@/components/ui/form'
import { GeneralForm } from './settings/GeneralForm'
import { ParsingForm } from './settings/parsing-form'
import { RetrievalForm } from './settings/retrieval-form'
import { LinkDataSource } from './settings/LinkDataSource'
import {
  buildKnowledgeSettingsUpdate,
  hasChunkingChanges,
} from './settings/knowledge-settings-form-values'
import { useSettingsDraft } from './settings/use-settings-draft'
import { useSettingsSaveActions } from './settings/settings-save-actions'
import { ChunkingScopeNote } from './settings/chunking-scope-note'
import { MetadataManageType } from '@/types/api'
import { PageEmptyState, PageLoadingState } from '@/components/patterns'
import { KnowledgeSectionTemplate } from './components/knowledge-section-template'
import { SettingsLayout, SettingsSection } from './settings/settings-layout'

const ManageMetadataModal = React.lazy(() =>
  import('./metadata/ManageMetadataModal').then((module) => ({
    default: module.ManageMetadataModal,
  })),
)

const KB_SETTINGS_FORM_ID = 'kb-settings-form'

const KnowledgeSettingsPage: React.FC = () => {
  const { t } = useTranslation()
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { knowledgeBase: currentKnowledgeBase, isError } =
    useFetchKnowledgeDetail(id, 'always')
  const { updateKnowledge } = useUpdateKnowledge()
  // Asked for here, so that they load together with the knowledge base.
  const models = useFetchMyLLMs()

  const [isLoading, setIsLoading] = React.useState(false)

  // Metadata 设置模态框状态
  const [metadataModalOpen, setMetadataModalOpen] = useConsumedSearchFlag(
    'openMetadata',
    'true',
  )

  // 初始化表单
  const form = useForm({
    resolver: zodResolver(createKnowledgeSettingsFormSchema(t)),
    defaultValues: getDefaultFormValues() as KnowledgeSettingsFormData,
  })
  /** Documents that keep the chunking they had when it was last changed here. */
  const [unchanged, setUnchanged] = React.useState<{
    datasetId: string
    documents: number
  } | null>(null)

  // 监听解析类型
  const parseType = useWatch({
    control: form.control,
    name: 'parseType',
    defaultValue: 1,
  })

  const parsers = useBuiltinParsers(parseType === 1)
  const { saved, dirty, markSaved, discard } = useSettingsDraft(
    form,
    currentKnowledgeBase,
  )

  // 提交表单
  const handleSubmit = async (data: KnowledgeSettingsFormData) => {
    if (!id || !parsers.runtimeReady) return
    const update = buildKnowledgeSettingsUpdate(id, data, saved)
    if (data.parseType === 1) {
      const unchanged =
        saved?.parseType === 1 && saved.parser_id === data.parser_id
      const available = parsers.available(data.parser_id)
      const retired = unchanged && data.parser_id === 'tag'
      if (
        (!unchanged && !available) ||
        (retired && form.getFieldState('parser_config').isDirty)
      ) {
        form.setError('parser_id', {
          message: t('knowledge.documents.chunkMethodModal.methodUnavailable', {
            method: data.parser_id,
          }),
        })
        return
      }
      // A method that is no longer offered, or stored under its older name,
      // stays as it is when only other settings are saved.
      if (
        unchanged &&
        (!available || currentKnowledgeBase?.parser_id === 'general')
      ) {
        delete update.parser_id
        delete update.pipeline_id
        // Keep the stored legacy graph intact when editing names or visibility.
        if (retired) delete update.parser_config
      }
    }

    try {
      setIsLoading(true)

      if (data.embd_id?.trim() === currentKnowledgeBase?.embd_id?.trim())
        // The backend refuses the whole save when a model it is sent is no
        // longer available, so one that stays as it is goes unmentioned.
        delete update.embd_id
      else if ((currentKnowledgeBase?.chunk_num ?? 0) > 0)
        await checkDatasetEmbedding(id, data.embd_id.trim())

      await updateKnowledge(update)
      if (saved && hasChunkingChanges(data, saved))
        setUnchanged({
          datasetId: id,
          documents: currentKnowledgeBase?.doc_num ?? 0,
        })
      markSaved(data)

      toast.success(t('knowledge.settings.successTitle'), {
        description: t('knowledge.settings.successMessage'),
      })
    } catch (error) {
      toast.error(t('knowledge.settings.errorTitle'), {
        description: t(
          error instanceof APIError && error.code === '10'
            ? 'knowledge.settings.embeddingIncompatible'
            : 'knowledge.settings.errorMessage',
        ),
      })
    } finally {
      setIsLoading(false)
    }
  }

  const save = useSettingsSaveActions({
    formId: KB_SETTINGS_FORM_ID,
    dirty,
    saving: isLoading || !parsers.runtimeReady,
    onDiscard: discard,
  })

  // Offline the request waits, and says so by neither loading nor failing.
  if (!currentKnowledgeBase && !isError) return <PageLoadingState />

  if (!currentKnowledgeBase) {
    return (
      <PageEmptyState
        title={t('knowledge.settings.missingTitle')}
        description={t('knowledge.settings.missingDescription')}
        action={
          <Button onClick={() => navigate(ROUTES.KNOWLEDGE)}>
            {t('knowledge.settings.backToList')}
          </Button>
        }
      />
    )
  }

  return (
    <Form {...form}>
      <KnowledgeSectionTemplate
        title={t('knowledge.settings.title')}
        subline={
          <p className="text-xs text-fg-subtle">
            {t('knowledge.settings.description')}
          </p>
        }
        status={save.status}
        actions={save.actions}
        bodyScroll="none"
      >
        {unchanged && unchanged.datasetId === id && unchanged.documents ? (
          <ChunkingScopeNote
            datasetId={id}
            documentCount={unchanged.documents}
            onDismiss={() => setUnchanged(null)}
          />
        ) : null}
        <SettingsLayout>
          <form
            id={KB_SETTINGS_FORM_ID}
            onSubmit={form.handleSubmit(handleSubmit)}
          >
            <SettingsSection name="basic">
              <GeneralForm avatarSeed={id} />
              <LinkDataSource kbId={id!} />
            </SettingsSection>
            <SettingsSection name="parsing">
              <ParsingForm
                datasetId={id || ''}
                tenantId={currentKnowledgeBase.tenant_id || ''}
                parsers={parsers}
                stored={currentKnowledgeBase}
                saving={isLoading}
                onMetadataSettingsClick={() => setMetadataModalOpen(true)}
                metadataCount={currentKnowledgeBase.metadata_settings?.length}
              />
            </SettingsSection>
            <SettingsSection name="retrieval">
              <RetrievalForm models={models} />
            </SettingsSection>
          </form>
        </SettingsLayout>
      </KnowledgeSectionTemplate>

      {id ? (
        <React.Suspense fallback={null}>
          <ManageMetadataModal
            open={metadataModalOpen}
            onClose={() => setMetadataModalOpen(false)}
            kbId={id}
            mode={MetadataManageType.SETTING}
            initialConfig={currentKnowledgeBase?.parser_config?.metadata}
            initialSettings={currentKnowledgeBase?.metadata_settings || []}
            onSuccess={() => {
              // 依赖 useUpdateKBMetadataSettings 的缓存失效逻辑
            }}
          />
        </React.Suspense>
      ) : null}
      {save.dialogs}
    </Form>
  )
}

export { KnowledgeSettingsPage }

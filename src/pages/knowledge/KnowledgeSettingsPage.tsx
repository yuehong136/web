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
import { BuiltinParserSelect } from '@/components/knowledge/document-parser/builtin-select'
import { useBuiltinParsers } from '@/hooks/use-builtin-parsers'
import { modelOptions } from '@/components/models/model-select-options'
import {
  useFetchKnowledgeDetail,
  useUpdateKnowledge,
} from '@/hooks/use-knowledge-request'
import { useFetchMyLLMs } from '@/hooks/use-llm-request'
import { ROUTES } from '@/constants'
import {
  createKnowledgeSettingsFormSchema,
  getDefaultFormValues,
  ParseTypeOptions,
  type KnowledgeSettingsFormData,
} from '@/types/knowledge-form'
import {
  Form,
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
} from '@/components/ui/form'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { GraphRagFormFields } from '@/components/forms/GraphRagFormFields'
import { RaptorFormFields } from '@/components/forms/RaptorFormFields'
import { GeneralForm } from './settings/GeneralForm'
import { ChunkMethodForm } from './settings/ChunkMethodForm'
import { DefaultTemplates } from './settings/default-templates'
import { PipelineSelect } from './settings/PipelineSelect'
import { LinkDataSource } from './settings/LinkDataSource'
import {
  buildKnowledgeSettingsUpdate,
  hasChunkingChanges,
} from './settings/knowledge-settings-form-values'
import { useSettingsDraft } from './settings/use-settings-draft'
import { SettingsSaveActions } from './settings/settings-save-actions'
import { ChunkingScopeNote } from './settings/chunking-scope-note'
import { MetadataManageType } from '@/types/api'
import { PageEmptyState } from '@/components/patterns'
import { KnowledgeSectionTemplate } from './components/knowledge-section-template'
import { SettingsSection } from './settings/settings-section'

const ParserVisualizationPanel = React.lazy(async () => ({
  default: (await import('./settings/ParserVisualizationPanel'))
    .ParserVisualizationPanel,
}))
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
  const { knowledgeBase: currentKnowledgeBase } = useFetchKnowledgeDetail(id)
  const { updateKnowledge } = useUpdateKnowledge()
  const {
    myLLMs,
    isLoading: isLoadingModels,
    isError: modelsError,
    refetch: retryModels,
  } = useFetchMyLLMs()

  const [isLoading, setIsLoading] = React.useState(false)

  // Metadata 设置模态框状态
  const [metadataModalOpen, setMetadataModalOpen] = useConsumedSearchFlag(
    'openMetadata',
    'true',
  )

  // 检查 URL 参数，自动打开元数据设置弹窗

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

  // 监听解析类型和解析器
  const parseType = useWatch({
    control: form.control,
    name: 'parseType',
    defaultValue: 1,
  })

  const parsers = useBuiltinParsers(parseType === 1)
  const selectedParserId = useWatch({
    control: form.control,
    name: 'parser_id',
  })

  const { saved, dirty, markSaved, discard } = useSettingsDraft(
    form,
    currentKnowledgeBase,
  )

  const embeddingModels = modelOptions(myLLMs, ['embedding'])

  // 提交表单
  const handleSubmit = async (data: KnowledgeSettingsFormData) => {
    if (!id) return
    const update = buildKnowledgeSettingsUpdate(id, data)
    if (data.parseType === 1) {
      const unchanged =
        saved?.parseType === 1 && saved.parser_id === data.parser_id
      const available = parsers.available(data.parser_id)
      if (!unchanged && !available) {
        form.setError('parser_id', {
          message: t('knowledge.documents.chunkMethodModal.methodUnavailable', {
            method: data.parser_id,
          }),
        })
        return
      }
      // Retain legacy methods and the original general alias when saving unrelated fields.
      if (
        unchanged &&
        (!available || currentKnowledgeBase?.parser_id === 'general')
      ) {
        delete update.parser_id
        delete update.pipeline_id
      }
    }

    try {
      setIsLoading(true)

      if (
        (currentKnowledgeBase?.chunk_num ?? 0) > 0 &&
        data.embd_id?.trim() !== currentKnowledgeBase?.embd_id?.trim()
      )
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

  const parserDescription = selectedParserId
    ? t(
        `knowledge.settings.parserDescription.details.${selectedParserId}.description`,
        { defaultValue: '' },
      )
    : ''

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
        actions={
          <SettingsSaveActions
            formId={KB_SETTINGS_FORM_ID}
            dirty={dirty}
            saving={isLoading}
            onDiscard={discard}
          />
        }
        bodyScroll="none"
      >
        {unchanged && unchanged.datasetId === id && unchanged.documents ? (
          <ChunkingScopeNote
            datasetId={id}
            documentCount={unchanged.documents}
            onDismiss={() => setUnchanged(null)}
          />
        ) : null}
        <div className="flex min-h-0 flex-1">
          <section
            aria-label={t('knowledge.settings.formLabel')}
            data-scroll-root="settings-body"
            className="scroll-area min-h-0 min-w-0 flex-1 overflow-y-auto"
          >
            <form
              id={KB_SETTINGS_FORM_ID}
              onSubmit={form.handleSubmit(handleSubmit)}
              className="mx-auto flex w-full max-w-[calc(45rem*var(--text-scale,1))] flex-col gap-space-lg px-space-md py-space-lg sm:px-space-xl"
            >
              <SettingsSection title={t('knowledge.settings.sections.basic')}>
                <GeneralForm
                  embeddingModelOptions={embeddingModels.options}
                  embeddingKnownOptions={embeddingModels.knownOptions}
                  embeddingModelError={modelsError}
                  onRetryModels={retryModels}
                  embeddingModelLoading={isLoadingModels}
                  avatarSeed={id}
                />
              </SettingsSection>

              <SettingsSection
                title={t('knowledge.settings.sections.indexing')}
              >
                <div className="space-y-space-lg">
                  <GraphRagFormFields />
                  <div className="border-t border-line-subtle pt-space-md">
                    <RaptorFormFields />
                  </div>
                </div>
              </SettingsSection>

              <SettingsSection
                title={t('knowledge.settings.sections.pipeline')}
              >
                <div className="space-y-space-md">
                  <FormField
                    control={form.control}
                    name="parseType"
                    render={({ field }) => (
                      <FormItem className="flex items-center gap-space-xs space-y-0">
                        <FormLabel className="w-1/4 shrink-0 text-sm text-fg-muted">
                          {t('knowledge.settings.fields.parseType')}
                        </FormLabel>
                        <div className="w-3/4">
                          <FormControl>
                            <RadioGroup
                              value={String(field.value)}
                              onValueChange={(val) => {
                                // Loading a saved pipeline can restart effects before useWatch settles.
                                if (Number(val) === 1) {
                                  form.setValue('pipeline_id', '')
                                  form.setValue('pipeline_edits', undefined)
                                }
                                field.onChange(Number(val))
                              }}
                              className="flex gap-space-lg"
                            >
                              {ParseTypeOptions.map((opt) => (
                                <label
                                  key={opt.value}
                                  className="flex cursor-pointer items-center gap-space-sm"
                                >
                                  <RadioGroupItem value={String(opt.value)} />
                                  <span className="text-sm text-fg-muted">
                                    {t(
                                      opt.value === 1
                                        ? 'knowledge.settings.options.parseType.builtin'
                                        : 'knowledge.settings.options.parseType.manual',
                                    )}
                                  </span>
                                </label>
                              ))}
                            </RadioGroup>
                          </FormControl>
                          <FormMessage className="mt-space-xs" />
                        </div>
                      </FormItem>
                    )}
                  />

                  {parseType === 1 && (
                    <>
                      <FormField
                        control={form.control}
                        name="parser_id"
                        render={({ field }) => (
                          <FormItem className="flex items-center gap-space-xs space-y-0">
                            <FormLabel
                              required
                              tooltip={t(
                                'knowledge.settings.fields.chunkMethodTooltip',
                              )}
                              className="w-1/4 shrink-0 text-sm text-fg-muted"
                            >
                              {t('knowledge.settings.fields.chunkMethod')}
                            </FormLabel>
                            <div className="w-3/4">
                              <FormControl>
                                <BuiltinParserSelect
                                  value={field.value}
                                  onChange={field.onChange}
                                  catalog={parsers}
                                  disabled={isLoading}
                                />
                              </FormControl>
                              <FormMessage className="mt-space-xs" />
                            </div>
                          </FormItem>
                        )}
                      />

                      {parserDescription ? (
                        <div className="flex items-start gap-space-xs">
                          <div className="w-1/4" />
                          <div className="w-3/4 rounded-radius-md border border-line-focus bg-info-soft px-space-base py-space-sm">
                            <p className="text-sm text-accent-fg">
                              {parserDescription}
                            </p>
                          </div>
                        </div>
                      ) : null}

                      {selectedParserId ? (
                        <div className="space-y-space-md border-t border-line-subtle pt-space-md">
                          {selectedParserId === 'naive' && id && (
                            <DefaultTemplates datasetId={id} />
                          )}
                          <ChunkMethodForm
                            onMetadataSettingsClick={() =>
                              setMetadataModalOpen(true)
                            }
                            metadataCount={
                              currentKnowledgeBase?.metadata_settings?.length ??
                              0
                            }
                          />
                        </div>
                      ) : null}
                    </>
                  )}

                  {parseType === 2 && (
                    <PipelineSelect
                      initialId={currentKnowledgeBase.pipeline_id ?? undefined}
                      initialConfig={currentKnowledgeBase.parser_config}
                      datasetId={id || ''}
                      tenantId={currentKnowledgeBase?.tenant_id || ''}
                      disabled={isLoading}
                    />
                  )}
                </div>
              </SettingsSection>

              <SettingsSection
                title={t('knowledge.settings.sections.datasource')}
              >
                <LinkDataSource kbId={id!} />
              </SettingsSection>
            </form>
          </section>
          <aside
            aria-label={t('knowledge.settings.previewLabel')}
            className="scroll-area hidden min-h-0 w-96 shrink-0 overflow-y-auto border-l border-line-subtle xl:block"
          >
            <section aria-label={t('knowledge.settings.previewLabel')}>
              {parseType === 1 ? (
                <React.Suspense
                  fallback={
                    <PageEmptyState
                      compact
                      title={t('knowledge.common.loading')}
                      description={t('knowledge.common.preparing')}
                    />
                  }
                >
                  <ParserVisualizationPanel selectedParser={selectedParserId} />
                </React.Suspense>
              ) : (
                <div className="space-y-space-sm p-space-lg">
                  <h3 className="text-base font-medium text-fg">
                    {t('knowledge.settings.pipelinePreview.title')}
                  </h3>
                  <p className="text-sm text-fg-subtle">
                    {t('knowledge.settings.pipelinePreview.description')}
                  </p>
                  <p className="text-sm text-fg-subtle">
                    {t('knowledge.settings.pipelinePreview.createTip')}
                  </p>
                </div>
              )}
            </section>
          </aside>
        </div>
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
    </Form>
  )
}

export { KnowledgeSettingsPage }

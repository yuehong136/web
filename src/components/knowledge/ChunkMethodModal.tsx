import type { FC } from 'react'
import { useCallback, useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FormProvider, useForm, useWatch } from 'react-hook-form'
import { Button, Switch } from '@/components/ui'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { LocaleResourceBoundary } from '@/locales/locale-boundary'
import { productLocaleRuntime } from '@/locales/i18n'
import { PipelineParameters } from '@/pages/knowledge/settings/PipelineParameters'
import { ChunkMethodForm } from '@/pages/knowledge/settings/ChunkMethodForm'
import { LLMModelItem } from '@/pages/knowledge/settings/configuration/common-item'
import type { Document, MetadataDefinition } from '@/types/api'
import { metadataConfigToFields } from '@/api/knowledge-metadata'
import type { DocumentParserSubmission } from '@/hooks/use-document-parser-modal'
import { ParserFieldScope } from '@/components/forms/parser-field-scope'
import {
  hydrateParserDraft,
  requiredSourceParser,
  sourceParserChoices,
  serializeParserDraft,
  type ParserFormValues,
} from './document-parser/draft'
import { parserErrorKey } from './document-parser/errors'
import { BuiltinParserSelect } from './document-parser/builtin-select'
import { useBuiltinParsers } from '@/hooks/use-builtin-parsers'
import {
  DocumentPipelineSelector,
  ParserModeSelector,
} from './document-parser/selectors'

interface ChunkMethodModalProps {
  open: boolean
  onClose: () => void
  document: Document | null
  datasetId: string
  tenantId: string
  actorKey: number
  session: number
  errorKey?: string
  onSubmit: (data: DocumentParserSubmission) => Promise<void>
  onMetadataSettingsClick?: (document: Document) => void
  savedMetadataSettings?: MetadataDefinition
  isLoading?: boolean
}

type DraftProps = Omit<ChunkMethodModalProps, 'document'> & {
  document: Document
}

function ParserDraftModal({
  open,
  onClose,
  document,
  datasetId,
  tenantId,
  actorKey,
  onSubmit,
  onMetadataSettingsClick,
  savedMetadataSettings,
  errorKey,
  isLoading = false,
}: DraftProps) {
  const { t } = useTranslation()
  // One immutable snapshot per open/session; background list updates do not rebase edits.
  const [initial] = useState(() => hydrateParserDraft(document))
  const [draftError, setDraftError] = useState<string>()
  const methods = useForm<ParserFormValues>({
    defaultValues: structuredClone(initial),
  })
  const { dirtyFields, isSubmitting } = methods.formState
  const parseType = useWatch({ control: methods.control, name: 'parseType' })
  const required = requiredSourceParser(document)
  const parsers = useBuiltinParsers(
    parseType === 1,
    sourceParserChoices(document),
  )
  const busy = isLoading || isSubmitting || !parsers.runtimeReady

  useEffect(() => {
    // Undefined means no metadata save; [] is an intentional clear.
    if (open && savedMetadataSettings !== undefined) {
      methods.setValue('parser_config.metadata', savedMetadataSettings, {
        shouldDirty: true,
      })
    }
  }, [methods, open, savedMetadataSettings])

  const handleSubmit = async (data: ParserFormValues) => {
    if (busy) return
    setDraftError(undefined)
    try {
      const patch = serializeParserDraft(initial, data, dirtyFields)
      if (patch.chunk_method && !parsers.available(patch.chunk_method)) {
        setDraftError('knowledge.documents.chunkMethodModal.configurationError')
        return
      }
      await onSubmit({ docId: document.id, patch })
    } catch (error) {
      setDraftError(parserErrorKey(error))
    }
  }

  const handleMetadataSettingsClick = useCallback(() => {
    onMetadataSettingsClick?.({
      ...document,
      parser_config: methods.getValues('parser_config'),
    })
  }, [document, methods, onMetadataSettingsClick])
  const metadata = useWatch({
    control: methods.control,
    name: 'parser_config.metadata',
  })
  const autoRaptorId = useId()
  const autoRaptor = useWatch({
    control: methods.control,
    name: 'parser_config.raptor.do_raptor',
  })
  const parserId = useWatch({ control: methods.control, name: 'parser_id' })
  const pipelineId = useWatch({ control: methods.control, name: 'pipeline_id' })

  const builtin =
    parseType === 1 && parsers.runtime === 'go' && parsers.available(parserId)
  const selected = parseType === 2 ? pipelineId : builtin ? parserId : ''
  const samePipeline =
    parseType === initial.parseType &&
    selected === (parseType === 2 ? initial.pipeline_id : initial.parser_id)
  const select = (
    ...[field, value]:
      ['parseType', 1 | 2] | ['parser_id' | 'pipeline_id', string]
  ) => {
    if (methods.getValues(field) !== value)
      methods.setValue('pipeline_edits', undefined, { shouldDirty: true })
    methods.setValue(field, value, { shouldDirty: true })
  }
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>
            {t('knowledge.settings.fields.chunkMethod')}
          </DialogTitle>
        </DialogHeader>
        <DialogBody>
          <FormProvider {...methods}>
            <ParserFieldScope.Provider value="document">
              <form
                id="document-parser-draft"
                onSubmit={methods.handleSubmit(handleSubmit)}
                className="space-y-space-base"
              >
                {(draftError || errorKey) && (
                  <p role="alert" className="text-danger-fg">
                    {t(draftError || errorKey!)}
                  </p>
                )}
                <ParserModeSelector
                  value={parseType}
                  disabled={busy}
                  onChange={(value) => select('parseType', value)}
                />
                <fieldset disabled={busy} className="space-y-space-base">
                  {parseType === 1 ? (
                    <BuiltinParserSelect
                      requiredMethod={required}
                      catalog={parsers}
                      value={parserId}
                      disabled={busy}
                      onChange={(value) => select('parser_id', value)}
                    />
                  ) : (
                    <DocumentPipelineSelector
                      value={pipelineId}
                      datasetId={datasetId}
                      tenantId={tenantId}
                      actorKey={actorKey}
                      disabled={busy}
                      onChange={(value) => select('pipeline_id', value)}
                    />
                  )}
                  {selected && (
                    <LocaleResourceBoundary
                      runtime={productLocaleRuntime}
                      namespaces={['flow']}
                    >
                      <PipelineParameters
                        key={selected}
                        pipelineId={selected}
                        documentId={document.id}
                        builtin={builtin}
                        stored={
                          samePipeline ? initial.parser_config : undefined
                        }
                        datasetId={datasetId}
                        tenantId={tenantId}
                        actorKey={actorKey}
                        disabled={busy}
                      />
                    </LocaleResourceBoundary>
                  )}
                  {parseType === 1 && parserId && !builtin && (
                    <>
                      <LLMModelItem documentScope />
                      <ChunkMethodForm
                        onMetadataSettingsClick={handleMetadataSettingsClick}
                        metadataCount={metadataConfigToFields(metadata).length}
                      />
                    </>
                  )}
                  <label
                    htmlFor={autoRaptorId}
                    className="flex items-center justify-between gap-space-sm text-sm text-fg"
                  >
                    {t('knowledge.settings.raptor.afterParsing')}
                    <Switch
                      id={autoRaptorId}
                      aria-label={t('knowledge.settings.raptor.afterParsing')}
                      checked={autoRaptor === true}
                      disabled={busy}
                      onCheckedChange={(checked) =>
                        methods.setValue(
                          'parser_config.raptor.do_raptor',
                          checked,
                          {
                            shouldDirty: true,
                          },
                        )
                      }
                    />
                  </label>
                </fieldset>
              </form>
            </ParserFieldScope.Provider>
          </FormProvider>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {t('knowledge.common.cancel')}
          </Button>
          <Button type="submit" form="document-parser-draft" loading={busy}>
            {t('knowledge.common.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export const ChunkMethodModal: FC<ChunkMethodModalProps> = (props) => {
  if (!props.open || !props.document) return null
  return (
    <ParserDraftModal
      key={`${props.tenantId}:${props.datasetId}:${props.document.id}:${props.actorKey}:${props.session}`}
      {...props}
      document={props.document}
    />
  )
}

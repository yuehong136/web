import { useMemo } from 'react'
import type { NavigateFunction } from 'react-router-dom'
import { metadataConfigToFields } from '@/api/knowledge-metadata'
import { ChunkMethodModal, ReparseConfirmModal } from '@/components/knowledge'
import type { KnowledgeBase } from '@/types/api'
import { MetadataManageType } from '@/types/metadata'
import { ManageMetadataModal } from '../../metadata'
import type { useDocumentPageModals } from '../hooks/use-document-page-modals'

interface DocumentSettingsDialogsProps {
  kbId: string
  knowledgeBase: KnowledgeBase | null
  pageModals: ReturnType<typeof useDocumentPageModals>
  onChanged: () => void
  navigate: NavigateFunction
}

/**
 * Metadata, parsing method and re-parse: the documents page's dialogs with
 * whole forms in them. They open each other, so their code comes as one.
 */
export function DocumentSettingsDialogs({
  kbId,
  knowledgeBase,
  pageModals,
  onChanged,
  navigate,
}: DocumentSettingsDialogsProps) {
  const metadata = pageModals.singleFileMetadataDoc?.parser_config?.metadata
  const metadataSettings = useMemo(
    () => metadataConfigToFields(metadata),
    [metadata],
  )

  return (
    <>
      <ManageMetadataModal
        open={pageModals.metadataModalOpen}
        onClose={() => pageModals.setMetadataModalOpen(false)}
        kbId={kbId}
        mode={MetadataManageType.MANAGE}
        onSuccess={onChanged}
        onNavigateToSettings={() => {
          navigate(`/knowledge/${kbId}/settings?openMetadata=true`)
        }}
      />

      {pageModals.editingDocMeta && (
        <ManageMetadataModal
          open={pageModals.docMetadataModalOpen}
          onClose={() => {
            pageModals.setDocMetadataModalOpen(false)
            pageModals.setEditingDocMeta(null)
          }}
          kbId={kbId}
          mode={MetadataManageType.UPDATE_SINGLE}
          documentId={pageModals.editingDocMeta.id}
          onSuccess={onChanged}
        />
      )}

      <ReparseConfirmModal
        open={pageModals.reparseModalOpen}
        onClose={pageModals.closeReparse}
        options={pageModals.reparseOptions}
        onOptionsChange={pageModals.setReparseOptions}
        onConfirm={pageModals.handleConfirmParse}
        documents={pageModals.reparsingDocs}
        knowledgeBase={knowledgeBase}
        isLoading={pageModals.isReparsing}
      />

      <ChunkMethodModal
        open={pageModals.chunkMethodModalOpen}
        onClose={pageModals.closeChunkMethodModal}
        datasetId={kbId}
        tenantId={knowledgeBase?.tenant_id ?? ''}
        actorKey={pageModals.parserModalActorKey}
        session={pageModals.parserModalSession}
        errorKey={pageModals.parserModalErrorKey}
        document={pageModals.editingParserDoc}
        onSubmit={pageModals.handleChunkMethodSubmit}
        onMetadataSettingsClick={
          pageModals.handleShowSingleFileMetadataSettings
        }
        savedMetadataSettings={pageModals.savedMetadataSettings}
        isLoading={pageModals.isUpdatingParser}
      />

      {pageModals.singleFileMetadataDoc && (
        <ManageMetadataModal
          open={pageModals.singleFileMetadataModalOpen}
          onClose={() => {
            pageModals.setSingleFileMetadataModalOpen(false)
            pageModals.setSingleFileMetadataDoc(null)
          }}
          kbId={kbId}
          mode={MetadataManageType.SINGLE_FILE_SETTING}
          documentId={pageModals.singleFileMetadataDoc.id}
          initialSettings={metadataSettings}
          initialConfig={metadata}
          onSuccess={pageModals.handleSingleFileMetadataSaved}
        />
      )}
    </>
  )
}

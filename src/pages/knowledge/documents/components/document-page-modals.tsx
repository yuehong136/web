import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { NavigateFunction } from 'react-router'
import { Button, Input } from '@/components/ui'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { prefersLessData, whenSettled } from '@/lib/idle'
import type { KnowledgeBase } from '@/types/api'
import { DocumentUploadModal } from '../../uploads/load'
import { DocumentSettingsDialogs, preloadDocumentSettings } from '../load'
import { DocumentCreateModal } from '../document-create-modal'
import { DocumentCreationMode } from '@/api/knowledge-rest'
import { GenerateDeleteConfirm } from '../generate'
import type { DocumentListState } from '../types'
import type { useDocumentPageModals } from '../hooks/use-document-page-modals'
import type { useGenerateState } from '../generate/hooks'
import type { useDocumentUpload } from '../hooks/use-document-upload'

type PageModals = ReturnType<typeof useDocumentPageModals>
type GenerateState = ReturnType<typeof useGenerateState>
type UploadEntry = ReturnType<typeof useDocumentUpload>

interface DocumentPageModalsProps {
  kbId?: string
  currentKnowledgeBase: KnowledgeBase | null
  listState: DocumentListState
  pageModals: PageModals
  /** Upload dialog entry; carries files dropped on the page. */
  upload?: UploadEntry
  generate: GenerateState
  navigate: NavigateFunction
  isRenaming: boolean
  isDeleting?: boolean
}

export function DocumentPageModals({
  kbId,
  currentKnowledgeBase,
  listState,
  pageModals,
  upload,
  generate,
  navigate,
  isRenaming,
  isDeleting = false,
}: DocumentPageModalsProps) {
  const { t } = useTranslation()
  const settingsOpen =
    pageModals.metadataModalOpen ||
    pageModals.docMetadataModalOpen ||
    pageModals.reparseModalOpen ||
    pageModals.chunkMethodModalOpen ||
    pageModals.singleFileMetadataModalOpen
  // Stays once opened, so a dialog keeps what it plays or saves while closing.
  const [settingsUsed, setSettingsUsed] = useState(false)
  if (settingsOpen && !settingsUsed) setSettingsUsed(true)
  useEffect(
    () =>
      prefersLessData() ? undefined : whenSettled(preloadDocumentSettings),
    [],
  )

  return (
    <>
      <Dialog
        open={pageModals.renameModalOpen}
        onOpenChange={(next) => !next && pageModals.setRenameModalOpen(false)}
      >
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>{t('knowledge.documents.renameTitle')}</DialogTitle>
          </DialogHeader>
          <DialogBody>
            <label
              htmlFor="newDocName"
              className="mb-space-xs block text-sm font-medium text-fg"
            >
              {t('knowledge.documents.newName')}
            </label>
            <Input
              id="newDocName"
              value={pageModals.newDocName}
              onChange={(e) => pageModals.setNewDocName(e.target.value)}
              placeholder={t('knowledge.documents.newNamePlaceholder')}
            />
          </DialogBody>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => pageModals.setRenameModalOpen(false)}
            >
              {t('knowledge.common.cancel')}
            </Button>
            <Button onClick={pageModals.handleRename} loading={isRenaming}>
              {t('knowledge.documents.confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={pageModals.deleteConfirmOpen}
        onOpenChange={(next) => !next && pageModals.setDeleteConfirmOpen(false)}
        onConfirm={pageModals.handleDelete}
        variant="destructive"
        pending={isDeleting}
        title={t('knowledge.documents.deleteTitle')}
        description={t('knowledge.documents.deleteDescription')}
        cancelLabel={t('knowledge.common.cancel')}
        confirmLabel={t('knowledge.documents.bulkActions.delete')}
      />

      <ConfirmDialog
        open={Boolean(pageModals.bulkDeleteIds)}
        onOpenChange={(next) => !next && pageModals.cancelBulkDelete()}
        onConfirm={() => void pageModals.confirmBulkDelete()}
        variant="destructive"
        pending={pageModals.isBulkDeleting}
        title={t('knowledge.documents.deleteTitle')}
        description={t(
          pageModals.bulkDeleteSkipped
            ? 'knowledge.documents.bulkDeletePartial'
            : 'knowledge.documents.bulkDeleteConfirm',
          {
            count: pageModals.bulkDeleteIds?.length ?? 0,
            skipped: pageModals.bulkDeleteSkipped,
          },
        )}
        cancelLabel={t('knowledge.common.cancel')}
        confirmLabel={t('knowledge.documents.bulkActions.delete')}
      />

      {kbId && upload && pageModals.uploadModalOpen && (
        <DocumentUploadModal
          key={upload.scope}
          onClose={upload.closeUpload}
          initial={upload.selection}
          kbId={kbId}
          table={upload.table}
        />
      )}

      {kbId && pageModals.createMode && (
        <DocumentCreateModal
          mode={pageModals.createMode}
          kbId={kbId}
          onClose={() => pageModals.setCreateMode(null)}
          onCreated={(document, mode) => {
            pageModals.setCreateMode(null)
            listState.refetch()
            if (mode === DocumentCreationMode.EMPTY) {
              navigate(`/knowledge/${kbId}/documents/${document.id}/chunks`)
            }
          }}
        />
      )}

      {kbId && settingsUsed && (
        <DocumentSettingsDialogs
          kbId={kbId}
          knowledgeBase={currentKnowledgeBase}
          pageModals={pageModals}
          onChanged={listState.refetch}
          navigate={navigate}
        />
      )}

      <GenerateDeleteConfirm
        open={generate.deleteConfirmOpen}
        loading={generate.isActionPending}
        type={generate.deletingType}
        onConfirm={generate.handleDeleteConfirm}
        onClose={generate.handleDeleteCancel}
      />
    </>
  )
}

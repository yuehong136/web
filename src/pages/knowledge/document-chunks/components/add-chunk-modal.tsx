import type { TagWeightFields } from '../use-tag-weights'
import { TagWeights } from './tag-weights'
import type { ReactNode } from 'react'
import {
  Image as ImageIcon,
  Key,
  MessageCircleQuestion,
  Plus,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button, TagEditor } from '@/components/ui'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { FileUploader, type UploadFile } from '@/components/ui/file-uploader'
import { Textarea } from '@/components/ui/textarea'

const ADD_CHUNK_IMAGE_MAX_SIZE_BYTES = 10 * 1024 * 1024

interface AddChunkModalProps {
  open: boolean
  onClose: () => void
  content: string
  onContentChange: (content: string) => void
  importantKwd: string[]
  onImportantKwdChange: (keywords: string[]) => void
  weightFields: TagWeightFields
  questionKwd: string[]
  onQuestionKwdChange: (questions: string[]) => void
  image: UploadFile[]
  onImageChange: (files: UploadFile[]) => void
  onCreate: () => void
  isPending?: boolean
  canSubmit?: boolean
}

export const AddChunkModal = ({
  open,
  onClose,
  content,
  onContentChange,
  importantKwd,
  onImportantKwdChange,
  weightFields,
  questionKwd,
  onQuestionKwdChange,
  image,
  onImageChange,
  onCreate,
  isPending = false,
  canSubmit = true,
}: AddChunkModalProps) => {
  const { t } = useTranslation()

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !isPending) onClose()
      }}
    >
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>{t('knowledge.chunks.modal.addTitle')}</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <fieldset
            disabled={isPending}
            inert={isPending}
            className="space-y-5"
            aria-busy={isPending}
          >
            <div>
              <span
                id="new-chunk-content-label"
                className="mb-2 block text-sm font-medium text-fg"
              >
                {t('knowledge.chunks.modal.content')}
              </span>
              <Textarea
                id="new-chunk-content"
                aria-labelledby="new-chunk-content-label"
                value={content}
                onChange={(event) => onContentChange(event.target.value)}
                placeholder={t('knowledge.chunks.modal.contentPlaceholder')}
                className="h-40 max-h-[60vh] resize-y rounded-md px-3 py-2"
              />
            </div>

            <div>
              <div className="mb-2 flex items-center gap-2">
                <ImageIcon className="size-icon-sm text-accent-fg" />
                <FieldLabel>{t('knowledge.chunks.modal.image')}</FieldLabel>
                <span className="text-xs text-fg-subtle">
                  {t('knowledge.chunks.modal.optional')}
                </span>
              </div>
              <FileUploader
                value={image}
                onValueChange={onImageChange}
                accept={{
                  'image/png': [],
                  'image/jpeg': [],
                  'image/webp': [],
                }}
                maxFileCount={1}
                maxSize={ADD_CHUNK_IMAGE_MAX_SIZE_BYTES}
                multiple={false}
                hideDropzoneOnMaxFileCount
                enableFolderUpload={false}
                title={t('knowledge.chunks.modal.imageUploaderTitle')}
                description={t(
                  'knowledge.chunks.modal.imageUploaderDescription',
                )}
                texts={{
                  selectFile: t('knowledge.chunks.modal.selectImage'),
                  selectedFiles: (count, maxFileCount) =>
                    t('knowledge.chunks.modal.selectedImages', {
                      count,
                      maxFileCount,
                    }),
                  clearAll: t('knowledge.chunks.modal.clearImage'),
                  totalSize: t('knowledge.chunks.modal.totalSize'),
                  remainingFiles: (count) =>
                    t('knowledge.chunks.modal.remainingImages', { count }),
                  removeFile: t('knowledge.chunks.modal.removeImage'),
                  tooManyFiles: (maxFileCount) =>
                    t('knowledge.chunks.modal.tooManyImages', { maxFileCount }),
                }}
                showProgress={false}
                compact
              />
            </div>

            <TagModalSection
              icon={<Key className="h-4 w-4 text-accent-fg" />}
              label={t('knowledge.chunks.modal.keywords')}
              value={importantKwd}
              onChange={onImportantKwdChange}
              placeholder={t('knowledge.chunks.modal.keywordPlaceholder')}
              variant="info"
            />

            <TagModalSection
              icon={
                <MessageCircleQuestion className="h-4 w-4 text-warning-fg" />
              }
              label={t('knowledge.chunks.modal.questions')}
              value={questionKwd}
              onChange={onQuestionKwdChange}
              placeholder={t('knowledge.chunks.modal.questionPlaceholder')}
              splitCommas={false}
              variant="warning"
            />

            <TagWeights {...weightFields} />
          </fieldset>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isPending}>
            {t('knowledge.chunks.modal.cancel')}
          </Button>
          <Button
            onClick={onCreate}
            disabled={!canSubmit || !content.trim()}
            loading={isPending}
          >
            <Plus className="mr-2 h-4 w-4" />
            {t('knowledge.chunks.modal.addChunk')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

interface TagModalSectionProps {
  icon: ReactNode
  label: string
  value: string[]
  onChange: (value: string[]) => void
  placeholder: string
  /** Off for whole questions, which have commas of their own. */
  splitCommas?: boolean
  variant: 'info' | 'warning'
}

const TagModalSection = ({
  icon,
  label,
  value,
  onChange,
  placeholder,
  splitCommas,
  variant,
}: TagModalSectionProps) => {
  const { t } = useTranslation()

  return (
    <div>
      <div className="mb-2 flex items-center gap-2">
        {icon}
        <FieldLabel>{label}</FieldLabel>
        <span className="text-xs text-fg-subtle">
          {t('knowledge.chunks.modal.optional')}
        </span>
      </div>
      <div className="rounded-lg border border-line bg-sunken p-3">
        <TagEditor
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          splitCommas={splitCommas}
          variant={variant}
        />
      </div>
    </div>
  )
}

const FieldLabel = ({ children }: { children: ReactNode }) => (
  <span className="mb-2 block text-sm font-medium text-fg">{children}</span>
)

import { useId, type Ref } from 'react'
import { Code, Eye } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ChunkContent } from '@/components/knowledge/chunk-content'
import { Button, Label } from '@/components/ui'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'

interface ChunkEditContentFieldProps {
  inputRef?: Ref<HTMLTextAreaElement>
  editingChunkContent: string
  onEditingChunkContentChange: (content: string) => void
  isMarkdownPreview: boolean
  onMarkdownPreviewChange: (preview: boolean) => void
}

export const ChunkEditContentField = ({
  inputRef,
  editingChunkContent,
  onEditingChunkContentChange,
  isMarkdownPreview,
  onMarkdownPreviewChange,
}: ChunkEditContentFieldProps) => {
  const { t } = useTranslation()
  const contentId = useId()

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label
          htmlFor={contentId}
          className="block text-sm font-medium text-fg-muted"
        >
          {t('knowledge.chunks.edit.content')}
        </Label>
        <Button
          variant="outline"
          size="sm"
          onClick={() => onMarkdownPreviewChange(!isMarkdownPreview)}
          className={cn(
            'flex items-center space-x-1 text-xs',
            isMarkdownPreview &&
              'border-line-focus bg-fill-hover text-accent-fg',
          )}
        >
          {isMarkdownPreview ? (
            <>
              <Code className="h-3 w-3" />
              <span>{t('knowledge.chunks.edit.edit')}</span>
            </>
          ) : (
            <>
              <Eye className="h-3 w-3" />
              <span>{t('knowledge.chunks.edit.preview')}</span>
            </>
          )}
        </Button>
      </div>

      <div className="min-h-[200px]">
        {isMarkdownPreview ? (
          <div className="scrollbar-thin h-full min-h-[200px] w-full overflow-y-auto rounded-md border border-line bg-sunken px-4 py-3">
            <ChunkContent
              html={editingChunkContent}
              className="text-sm leading-relaxed text-fg"
            />
          </div>
        ) : (
          <Textarea
            ref={inputRef}
            id={contentId}
            aria-label={t('knowledge.chunks.edit.content')}
            value={editingChunkContent}
            onChange={(event) =>
              onEditingChunkContentChange(event.target.value)
            }
            className="field-sizing-content min-h-[200px] rounded-md px-3 py-2 font-mono leading-relaxed"
            placeholder={t('knowledge.chunks.edit.contentPlaceholder')}
          />
        )}
      </div>
    </div>
  )
}

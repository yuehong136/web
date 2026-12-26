import { memo, useState } from 'react'
import { X, CheckCircle2, AlertCircle, Loader2, RotateCcw } from 'lucide-react'
import { cn, formatBytes } from '@/lib/utils'
import { Button } from '../button'
import { Progress } from '../progress'
import { Tooltip } from '../tooltip'
import { getFileIcon, getFileColor } from './utils'
import type { FileUploaderTexts, UploadFile } from './types'

interface FileCardProps {
  file: UploadFile
  index: number
  onRemove: (index: number) => void
  onRetry?: (index: number) => void
  showProgress?: boolean
  compact?: boolean
  texts: FileUploaderTexts
}

export const FileCard = memo(function FileCard({
  file,
  index,
  onRemove,
  onRetry,
  showProgress,
  compact,
  texts,
}: FileCardProps) {
  const IconComponent = getFileIcon(file.name)
  const colors = getFileColor(file.name)
  const ext = /\.([^.]+)$/.exec(file.name ?? '')?.[1].toUpperCase()

  const isImage = file.type?.startsWith('image/') ?? false
  const [imgError, setImgError] = useState(false)

  return (
    <div
      className={cn(
        'flex animate-in items-center gap-3 rounded-radius-lg border transition-colors duration-(--motion-panel) fade-in slide-in-from-top-1 motion-reduce:animate-none',
        compact ? 'p-2' : 'p-3',
        file.status === 'error'
          ? 'border-danger-line bg-danger-soft'
          : file.status === 'success'
            ? 'border-success-line bg-success-soft'
            : file.status === 'uploading'
              ? 'border-info-line bg-info-soft'
              : 'border-line-subtle bg-sunken hover:border-line',
      )}
    >
      <div
        className={cn(
          'flex shrink-0 items-center justify-center overflow-hidden rounded-radius-md',
          compact ? 'size-9' : 'size-10',
        )}
        style={{ backgroundColor: colors.bg }}
      >
        {isImage && file.preview && !imgError ? (
          <img
            src={file.preview}
            alt={file.name}
            className="h-full w-full object-cover"
            onError={() => setImgError(true)}
          />
        ) : (
          <IconComponent
            aria-hidden="true"
            className="size-5"
            style={{ color: colors.text }}
          />
        )}
      </div>

      <div className="min-w-0 flex-1 space-y-1">
        <Tooltip content={file.name}>
          <p
            className={cn(
              'truncate font-medium text-fg',
              compact ? 'text-xs' : 'text-sm',
            )}
          >
            {file.name}
          </p>
        </Tooltip>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-fg-subtle tabular-nums">
            {ext ? `${ext} · ` : ''}
            {formatBytes(file.size)}
          </span>
          {file.status === 'success' && (
            <span className="flex animate-in items-center gap-1 text-xs text-fg duration-(--motion-page) fade-in slide-in-from-left-1">
              <CheckCircle2 className="h-3 w-3 text-success-fg" />
              <span className={compact ? 'hidden' : ''}>
                {texts.uploadSuccess}
              </span>
            </span>
          )}
          {file.status === 'error' && (
            <span className="flex animate-in items-center gap-1 text-xs text-fg duration-(--motion-page) fade-in slide-in-from-left-1">
              <AlertCircle className="h-3 w-3 text-danger-fg" />
              <span className={compact ? 'hidden' : ''}>
                {file.error || texts.uploadFailed}
              </span>
            </span>
          )}
          {file.status === 'uploading' && (
            <span className="flex animate-in items-center gap-1 text-xs text-fg duration-(--motion-page) fade-in slide-in-from-left-1">
              <Loader2 className="h-3 w-3 animate-spin text-info-fg" />
              <span className={compact ? 'hidden' : ''}>
                {typeof file.progress === 'number'
                  ? `${Math.round(file.progress)}%`
                  : texts.uploading}
              </span>
            </span>
          )}
        </div>
        {showProgress &&
          file.status === 'uploading' &&
          typeof file.progress === 'number' && (
            <div className="animate-in pt-1 duration-(--motion-page) fade-in slide-in-from-bottom-1">
              <Progress
                value={file.progress}
                className="h-1.5 [&>div]:bg-info-fg"
              />
            </div>
          )}
      </div>

      <div className="flex items-center gap-1">
        {file.status === 'error' && onRetry && (
          <Tooltip content={texts.retryUpload}>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`${texts.retryUpload} ${file.name}`}
              onClick={() => onRetry(index)}
              className="h-7 w-7"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </Button>
          </Tooltip>
        )}
        <Tooltip content={texts.removeFile}>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`${texts.removeFile} ${file.name}`}
            onClick={() => onRemove(index)}
            className="h-7 w-7 text-fg-subtle"
          >
            <X className="h-4 w-4" />
          </Button>
        </Tooltip>
      </div>
    </div>
  )
})

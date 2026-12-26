import { CloudUpload, FolderUp, Upload } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { UploadMode } from './types'

export type DropzoneState = 'idle' | 'ready' | 'over' | 'rejected'

const sheet =
  'dropzone-sheet absolute inset-1 rounded-radius-lg border border-accent-line bg-surface'

const tileTone: Record<DropzoneState, string> = {
  idle: 'border-line text-fg-muted shadow-elevation-low',
  ready: 'border-accent-line text-accent-fg shadow-elevation-medium',
  over: 'border-accent-line text-accent-fg shadow-elevation-high',
  rejected: 'border-danger-line text-danger-fg shadow-elevation-low',
}

/** The upload mark, with the number of files over the area on its corner. */
export function DropzoneArt({
  mode,
  state,
  count,
}: {
  mode: UploadMode
  state: DropzoneState
  count: number
}) {
  const over = state === 'over'
  const Icon = mode === 'folder' ? FolderUp : over ? CloudUpload : Upload
  return (
    <span aria-hidden="true" className="relative size-16">
      <span className={sheet} />
      <span className={sheet} />
      <span className="dropzone-lift absolute inset-0">
        <span
          className={cn(
            'dropzone-tile grid size-full place-items-center rounded-radius-xl border bg-surface',
            tileTone[state],
          )}
        >
          <Icon className="size-7" />
        </span>
        {over && count > 1 && (
          <span className="absolute -top-2 -right-2 flex h-6 min-w-6 animate-in items-center justify-center rounded-radius-full bg-accent-solid px-space-xs text-xs font-semibold text-accent-on-solid tabular-nums duration-(--motion-panel) zoom-in-50 motion-reduce:animate-none">
            {count}
          </span>
        )}
      </span>
    </span>
  )
}

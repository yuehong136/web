import type {
  FileType,
  PreviewResource,
} from '@/lib/knowledge/preview-resource'
import type { SourceLocation } from '@/lib/knowledge/source-location'

export type { FileType }

/** Reports in how many places a preview found the passage `key`. */
export type OnLocate = (result: { key: string; count: number }) => void

export interface DocumentPreviewProps {
  resource: PreviewResource
  docName?: string
  docType?: string
  /** The passage to open at and to mark. */
  location?: SourceLocation
  onLocate?: OnLocate
  className?: string
  collapsible?: boolean
  defaultCollapsed?: boolean
  onCollapsedChange?: (collapsed: boolean) => void
  onClose?: () => void
  hideHeader?: boolean
  canDownload?: boolean
}

export interface CSVData {
  rows: string[][]
  headers: string[]
}

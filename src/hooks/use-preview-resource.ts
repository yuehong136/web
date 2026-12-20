import { getGeneratedAttachmentPreviewUrl } from '@/api/document-files'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  assertNonEmptyBlob,
  assertPreviewResponse,
  createPreviewObjectUrl,
  fetchPreviewResource,
  getDocumentUrl,
  getFileType,
  getPreviewErrorCategory,
  isAbortError,
  isZipLikeBlob,
  readBlobAsArrayBuffer,
  readBlobAsText,
  revokePreviewObjectUrl,
  type FileType,
  type PreviewResource,
  type PreviewResourceReady,
} from '@/lib/knowledge/preview-resource'

interface UsePreviewResourceParams {
  docId?: string | null
  docName?: string
  docType?: string
  generatedAttachment?: boolean
  loadBlob?: (signal: AbortSignal) => Promise<Blob>
}

const INITIAL_RESOURCE: PreviewResource = {
  kind: 'idle',
  fileType: 'unknown',
}

const OBJECT_URL_FILE_TYPES: FileType[] = ['pdf', 'image', 'video']
const TEXT_FILE_TYPES: FileType[] = ['txt', 'md', 'csv']
const ARRAY_BUFFER_FILE_TYPES: FileType[] = ['docx', 'xlsx', 'pptx']

export const usePreviewResource = ({
  docId,
  docName,
  docType,
  generatedAttachment,
  loadBlob,
}: UsePreviewResourceParams): PreviewResource => {
  const objectUrlRef = useRef<string | null>(null)
  const [resource, setResource] = useState<PreviewResource>(INITIAL_RESOURCE)

  const fileType = useMemo(
    () => getFileType(docName, docType),
    [docName, docType],
  )
  const sourceUrl = useMemo(() => {
    if (!docId) return undefined
    return generatedAttachment
      ? getGeneratedAttachmentPreviewUrl(docId, docType)
      : getDocumentUrl(docId)
  }, [docId, generatedAttachment, docType])

  useEffect(() => {
    if (!docId || !sourceUrl) {
      revokePreviewObjectUrl(objectUrlRef.current)
      objectUrlRef.current = null
      return undefined
    }

    if (fileType === 'unknown') {
      revokePreviewObjectUrl(objectUrlRef.current)
      objectUrlRef.current = null
      return undefined
    }

    const controller = new AbortController()
    let mounted = true

    const loadResource = async () => {
      revokePreviewObjectUrl(objectUrlRef.current)
      objectUrlRef.current = null

      let nextObjectUrl: string | null = null

      try {
        let blob: Blob
        if (loadBlob) {
          blob = await loadBlob(controller.signal)
        } else {
          const response = await fetchPreviewResource(
            sourceUrl,
            controller.signal,
          )
          await assertPreviewResponse(response)
          blob = await response.blob()
        }
        assertNonEmptyBlob(blob)

        if (fileType === 'docx' && !(await isZipLikeBlob(blob))) {
          if (mounted) {
            setResource({
              kind: 'unsupported',
              fileType,
              sourceUrl,
            })
          }
          return
        }

        const nextResource: PreviewResourceReady = {
          kind: 'ready',
          fileType,
          sourceUrl,
          blob,
        }

        if (OBJECT_URL_FILE_TYPES.includes(fileType)) {
          nextObjectUrl = createPreviewObjectUrl(blob)
          nextResource.objectUrl = nextObjectUrl
        }

        if (TEXT_FILE_TYPES.includes(fileType)) {
          nextResource.text = await readBlobAsText(blob)
        }

        if (ARRAY_BUFFER_FILE_TYPES.includes(fileType)) {
          nextResource.arrayBuffer = await readBlobAsArrayBuffer(blob)
        }

        if (!mounted) {
          revokePreviewObjectUrl(nextObjectUrl)
          return
        }

        objectUrlRef.current = nextObjectUrl
        setResource(nextResource)
      } catch (error) {
        revokePreviewObjectUrl(nextObjectUrl)
        if (isAbortError(error)) return

        if (mounted) {
          setResource({
            kind: 'error',
            fileType,
            sourceUrl,
            category: getPreviewErrorCategory(error),
          })
        }
      }
    }

    void loadResource()

    return () => {
      mounted = false
      controller.abort()
      revokePreviewObjectUrl(objectUrlRef.current)
      objectUrlRef.current = null
    }
  }, [docId, fileType, sourceUrl, loadBlob])

  if (!docId || !sourceUrl) return INITIAL_RESOURCE
  if (fileType === 'unknown')
    return { kind: 'unsupported', fileType, sourceUrl }
  if (
    resource.kind === 'idle' ||
    resource.sourceUrl !== sourceUrl ||
    resource.fileType !== fileType
  ) {
    return { kind: 'loading', fileType, sourceUrl }
  }
  return resource
}

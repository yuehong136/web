import { MediaWorkspace } from '@/components/page-templates/media-workspace'
import { DrawingWorkspace } from '@/pages/images/drawing-workspace'

export function ImagesPage() {
  return (
    <MediaWorkspace kind="images">
      {(reference) => <DrawingWorkspace reference={reference} />}
    </MediaWorkspace>
  )
}

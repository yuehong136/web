import { MediaWorkspace } from '@/components/page-templates/media-workspace'
import { DrawingWorkspace } from './drawing-workspace'

export function ImagesPage() {
  return (
    <MediaWorkspace kind="images">
      {(reference) => <DrawingWorkspace reference={reference} />}
    </MediaWorkspace>
  )
}

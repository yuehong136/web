import type { BakeReceipt } from '@/api/creative-stage'

export const labels = {
  build_character: 'pgBuild',
  animate_scene: 'pgAnimation',
  render_frames: 'pgRendering',
  export_scene: 'pgDelivery',
  assemble: 'pgMux',
  queued: 'queued',
  running: 'running',
  interrupted: 'interrupted',
  complete: 'pgFinish',
  failed: 'failed',
  cancelled: 'cancelled',
} as const

export function frameProgress(bake: BakeReceipt) {
  return bake.steps.render_frames?.receipt.completed === bake.frames
    ? bake.frames
    : bake.done
}

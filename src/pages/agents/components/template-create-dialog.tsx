import { lazyPanel } from '@/components/ui/lazy-panel'
import { prefersLessData } from '@/lib/idle'
import type { AgentTemplate } from '@/types/agent'

const TemplateDialog = lazyPanel(
  async () => ({
    default: (await import('./template-dialog')).TemplateDialog,
  }),
  <></>,
)

/** Fetches the preview ahead of the first click, so it opens at once. */
export const warmTemplates = () => {
  if (!prefersLessData()) void TemplateDialog.preload()
}

/** Shows what a template contains and creates an agent from it. */
export function TemplateCreateDialog({
  template,
  onClose,
}: {
  template: AgentTemplate | null
  onClose: () => void
}) {
  return template ? (
    <TemplateDialog key={template.id} template={template} onClose={onClose} />
  ) : null
}

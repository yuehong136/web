import { useEffect } from 'react'
import { lazyPanel } from '@/components/ui/lazy-panel'
import { prefersLessData, whenSettled } from '@/lib/idle'

const CreateSearchForm = lazyPanel(
  async () => ({
    default: (await import('./create-search-form')).CreateSearchForm,
  }),
  <></>,
)

export default function CreateSearchDialog({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  // Fetched once the page is there, so that it opens at once.
  useEffect(() => {
    if (prefersLessData()) return
    return whenSettled(() => void CreateSearchForm.preload())
  }, [])
  return open ? <CreateSearchForm onClose={onClose} /> : null
}

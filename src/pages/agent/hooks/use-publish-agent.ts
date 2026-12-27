import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@/lib/toast'
import { useSaveGraph } from './use-save-graph'

/** Saves the canvas as a published version and keeps the token of its link. */
export function usePublishAgent({
  id,
  title,
  readToken,
}: {
  id: string
  title: string
  /** Left out where no link may be handed on. */
  readToken?: () => Promise<string>
}) {
  const { t } = useTranslation()
  // What became of it is said here, once.
  const { saveGraph } = useSaveGraph(id, false)
  const [shareToken, setShareToken] = useState('')

  const publish = async (note: string) => {
    const saved = await saveGraph(title, { release: true })
    if (!saved) {
      toast.error(t('agent.editor.publishSaveFailed'))
      return false
    }
    // The version is out, with or without a link to hand on.
    setShareToken((await readToken?.().catch(() => '')) ?? '')
    toast.success(
      note
        ? t('agent.editor.publishSuccessWithNote', { note })
        : t('agent.editor.publishSuccess'),
    )
    return true
  }

  return { publish, shareToken }
}

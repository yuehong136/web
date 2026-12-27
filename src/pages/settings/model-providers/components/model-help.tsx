import type { ReactNode } from 'react'
import { ExternalLink } from 'lucide-react'
import { useTranslation } from 'react-i18next'

// Only a reviewed documentation target may open from model hints. Neither
// instance names nor URLs from a provider should become navigation targets.
export const MODEL_SETUP_GUIDE = 'https://ragflow.io/docs/llm_api_key_setup'

export function ModelHelp({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  if (typeof children !== 'string' || !children.includes(MODEL_SETUP_GUIDE))
    return children

  const parts: ReactNode[] = []
  let offset = 0
  const urls =
    /(?<![^\s(（“‘，。；：、])https?:\/\/[^\s<>"'）)“”‘’，。！？；：、]+/gu
  for (const match of children.matchAll(urls)) {
    const url = match[0].replace(/[.,;:!?]+$/u, '')
    if (url !== MODEL_SETUP_GUIDE) continue
    parts.push(
      children.slice(offset, match.index),
      <a
        key={match.index}
        href={MODEL_SETUP_GUIDE}
        rel="noopener noreferrer"
        target="_blank"
        className="inline-flex min-h-7 items-center gap-space-2xs rounded-radius-sm text-xs text-accent-fg underline underline-offset-2 focus-ring"
        onClick={(event) => event.stopPropagation()}
      >
        {t('settings.models.defaultsGuide')}
        <ExternalLink className="size-icon-xs" aria-hidden />
      </a>,
    )
    offset = match.index + url.length
  }
  return (
    <>
      {parts}
      {children.slice(offset)}
    </>
  )
}

import type { ComponentProps } from 'react'
import { Download, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/tooltip'
import { downloadTextFile } from '@/lib/download'

/** An action on the text, named on hover and for assistive technology. */
export function ArticleTool({
  icon: Icon,
  label,
  ...props
}: { icon: LucideIcon; label: string } & Omit<
  ComponentProps<typeof Button>,
  'children' | 'aria-label'
>) {
  return (
    <Tooltip content={label} asChild>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={label}
        {...props}
      >
        <Icon aria-hidden className="size-icon-sm" />
      </Button>
    </Tooltip>
  )
}

export function DownloadMarkdown({
  title,
  content,
  savedAt,
}: {
  title: string
  content: string
  /** When a former version was saved, which tells its file from the current one. */
  savedAt?: number
}) {
  const { t } = useTranslation()
  return (
    <ArticleTool
      icon={Download}
      label={t(
        savedAt
          ? 'knowledge.compilation.downloadRevision'
          : 'knowledge.compilation.download',
      )}
      onClick={() => {
        const name =
          title
            .replace(/[^\p{L}\p{N} _-]/gu, '_')
            .trim()
            .slice(0, 60) || 'Wiki'
        const version = savedAt ? ' ' + fileTime(savedAt) : ''
        downloadTextFile(content, name + version + '.md', 'text/markdown')
      }}
    />
  )
}

/** Local time as a file name can hold it, e.g. `2026-12-20 14-30-05`. */
const fileTime = (time: number) =>
  new Date(time).toLocaleString('sv-SE').replaceAll(':', '-')

import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Download, File, PanelLeft } from 'lucide-react'
import XMarkdown, {
  type ComponentProps,
  type XMarkdownProps,
} from '@ant-design/x-markdown'
import { Button } from '@/components/ui/button'
import { PageLoadingState, PageEmptyState } from '@/components/patterns'
import { FileKindTile } from '@/components/patterns/file-kind-tile'
import { SkillErrorState, saveSkillBlob } from './skill-shared'
import '@/styles/typography.css'

const WEB_LINK = /^https?:\/\//

/** Only web links stay clickable, and always in a new, unlinked tab. */
const SkillLink = ({
  href,
  children,
}: ComponentProps<{ href?: string; children?: ReactNode }>) => (
  <a
    href={href && WEB_LINK.test(href) ? href : undefined}
    target="_blank"
    rel="noopener noreferrer"
  >
    {children}
  </a>
)

// Skill files are untrusted: remote images are never fetched.
const NoImage = () => null
/** The page has its own h1, so a file's headings start one level below it. */
const heading = (Tag: 'h2' | 'h3' | 'h4' | 'h5' | 'h6') =>
  function SkillHeading({ children }: ComponentProps) {
    return <Tag>{children}</Tag>
  }
const COMPONENTS = {
  a: SkillLink,
  img: NoImage,
  h1: heading('h2'),
  h2: heading('h3'),
  h3: heading('h4'),
  h4: heading('h5'),
  h5: heading('h6'),
}
const STATIC = { hasNextChunk: false }
// Raw HTML is dropped, as before; `escapeRawHtml` keeps it inert regardless.
const SKIP_HTML: XMarkdownProps['config'] = { renderer: { html: () => '' } }

/** Pictures a browser only decodes; SVG can carry more and stays source. */
const PICTURES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
}

function SkillPicture({
  blob,
  type,
  name,
  onError,
}: {
  blob: Blob
  type: string
  name: string
  onError: () => void
}) {
  const show = useCallback(
    (image: HTMLImageElement) => {
      const url = URL.createObjectURL(new Blob([blob], { type }))
      image.src = url
      return () => URL.revokeObjectURL(url)
    },
    [blob, type],
  )
  return (
    <img
      ref={show}
      alt={name}
      onError={onError}
      className="h-auto rounded-radius-md border border-line-subtle"
    />
  )
}

/** Untrusted Markdown: no raw HTML, remote images, or executable links. */
export function SkillDocument({
  path,
  blob,
  error,
  onRetry,
  onBrowse,
}: {
  path: string
  blob?: Blob
  error?: unknown
  onRetry?: () => void
  /** Opens the file list where it does not stand beside the text. */
  onBrowse?: () => void
}) {
  const { t } = useTranslation()
  const [content, setContent] = useState<{
    blob: Blob
    text: string | null
  } | null>(null)
  const [source, setSource] = useState(false)
  const [broken, setBroken] = useState<Blob>()
  useEffect(() => {
    let active = true
    if (blob)
      void blob.arrayBuffer().then((bytes) => {
        let text: string | null = null
        try {
          text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
          if (text.includes('\0')) text = null
        } catch {
          /* Binary files stay downloadable. */
        }
        if (active) setContent({ blob, text })
      })
    return () => {
      active = false
    }
  }, [blob])
  const markdown = /\.md$/i.test(path)
  const text = blob && content?.blob === blob ? content.text : undefined
  const name = path.split('/').pop() || 'file'
  const picture = PICTURES[name.split('.').pop()?.toLowerCase() ?? '']
  return (
    <div className="skill-reader-main">
      <div className="skill-reader-head">
        {onBrowse ? (
          <Button
            variant="ghost"
            aria-haspopup="dialog"
            className="h-11 min-w-0 shrink px-space-sm font-normal"
            onClick={onBrowse}
          >
            <PanelLeft aria-hidden="true" className="size-icon-sm" />
            <span className="sr-only">{t('skills.files')} </span>
            {path ? (
              <span className="truncate">{path}</span>
            ) : (
              <span aria-hidden="true">{t('skills.files')}</span>
            )}
          </Button>
        ) : (
          path && (
            <span
              title={path}
              className="flex min-w-0 items-center gap-space-sm text-sm text-fg-muted"
            >
              <FileKindTile name={path} size="sm" />
              <span className="truncate">{path}</span>
            </span>
          )
        )}
        <span className="flex-1" />
        {markdown && typeof text === 'string' && (
          <Button
            variant="ghost"
            className="text-fg-muted max-md:h-11"
            onClick={() => setSource(!source)}
          >
            {t(source ? 'skills.preview' : 'skills.sourceText')}
          </Button>
        )}
        {blob && !error && (
          <Button
            variant="ghost"
            size="icon"
            className="text-fg-muted max-md:size-11"
            aria-label={t('skills.downloadFile')}
            title={t('skills.downloadFile')}
            onClick={() => saveSkillBlob(blob, name)}
          >
            <Download aria-hidden="true" className="size-icon-sm" />
          </Button>
        )}
      </div>
      {/* Another file starts at its top. */}
      <section
        key={path}
        aria-label={path || t('skills.preview')}
        data-scroll-root="skill-document"
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a scrollable region must be reachable by keyboard
        tabIndex={0}
        className="skill-reader-body scroll-area focus-ring-inset"
      >
        {!path ? (
          <PageEmptyState title={t('skills.chooseFile')} />
        ) : error ? (
          <SkillErrorState
            title={t('skills.reader.fileFailed')}
            error={error}
            onRetry={onRetry}
          />
        ) : text === undefined ? (
          <PageLoadingState
            compact
            title={t('skills.loading')}
            description=""
          />
        ) : blob && picture && broken !== blob ? (
          <SkillPicture
            blob={blob}
            type={picture}
            name={name}
            onError={() => setBroken(blob)}
          />
        ) : blob && text === null ? (
          <PageEmptyState
            icon={<File className="size-6" aria-hidden="true" />}
            title={name}
            description={t('skills.binary')}
            action={
              <Button
                variant="outline"
                onClick={() => saveSkillBlob(blob, name)}
              >
                {t('skills.downloadFile')}
              </Button>
            }
          />
        ) : !text ? (
          <PageEmptyState
            icon={<File className="size-6" aria-hidden="true" />}
            title={t('skills.emptyFile')}
          />
        ) : markdown && !source ? (
          <article className="prose break-words text-fg">
            <XMarkdown
              components={COMPONENTS}
              config={SKIP_HTML}
              streaming={STATIC}
              escapeRawHtml
            >
              {text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '')}
            </XMarkdown>
          </article>
        ) : (
          <pre className="font-mono text-sm break-words whitespace-pre-wrap">
            {text}
          </pre>
        )}
      </section>
    </div>
  )
}

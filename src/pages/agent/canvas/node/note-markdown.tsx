import XMarkdown, {
  type ComponentProps,
  type XMarkdownProps,
} from '@ant-design/x-markdown'
import { memo, type ReactNode } from 'react'
import './note-markdown.css'

const SAFE_LINK = /^(https?:|mailto:)/i

/** Opens in a new tab. A click on it is not the start of a drag. */
const NoteLink = ({
  href,
  children,
}: ComponentProps<{ href?: string; children?: ReactNode }>) =>
  href && SAFE_LINK.test(href) ? (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="nodrag text-accent-fg underline underline-offset-2"
    >
      {children}
    </a>
  ) : (
    <span>{children}</span>
  )

/** A canvas can come from someone else: its notes fetch nothing by themselves. */
const NoteImage = ({ alt }: ComponentProps<{ alt?: string }>) => (
  <span>{alt}</span>
)

const COMPONENTS = { a: NoteLink, img: NoteImage }
const STATIC = { hasNextChunk: false }
// People press Enter once for a new line, as in the field they type in.
const CONFIG: XMarkdownProps['config'] = { gfm: true, breaks: true }

/** The text of a note. Raw HTML in it is shown as text, never parsed. */
const NoteMarkdown = memo(function NoteMarkdown({ text }: { text: string }) {
  return (
    <XMarkdown
      className="note-markdown"
      components={COMPONENTS}
      config={CONFIG}
      streaming={STATIC}
      escapeRawHtml
    >
      {text}
    </XMarkdown>
  )
})
export default NoteMarkdown

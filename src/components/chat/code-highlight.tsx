import { useEffect, useState } from 'react'
import { useShikiHighlighter } from 'react-shiki/core'
import {
  loadCodeHighlighter,
  type CodeHighlighter,
} from '@/components/chat/code-highlighter'
import { CODE_THEME } from '@/components/chat/shiki-engine'

const PLAIN_LANGUAGE = 'text'

interface CodeHighlightProps {
  code: string
  language: string
  streaming: boolean
}
function PlainCode({ code }: { code: string }) {
  return (
    <pre className="m-0 overflow-x-auto px-space-md py-space-base text-sm leading-relaxed">
      <code className="font-mono text-fg">{code}</code>
    </pre>
  )
}
/**
 * How long a streamed block waits between two highlighting passes. Each pass
 * tokenises the whole block, so the wait grows with it and a long block is
 * not tokenised again for every few lines that arrive.
 */
const streamingDelay = (code: string) =>
  Math.min(1000, Math.max(120, Math.round(code.length / 20)))

function HighlightedCode({
  highlighter,
  ...props
}: CodeHighlightProps & { highlighter: CodeHighlighter }) {
  const highlighted = useShikiHighlighter(
    props.code,
    props.language,
    CODE_THEME,
    { highlighter, delay: props.streaming ? streamingDelay(props.code) : 0 },
  )
  return highlighted ?? <PlainCode code={props.code} />
}

/** Language loading never changes the owner or content of the code block. */
export function CodeHighlight(props: CodeHighlightProps) {
  // The opening fence of a streamed block arrives a few characters at a time,
  // and the start of one language is often the name of another (`typ`, on
  // the way to `typescript`, is Typst, which brings some forty grammars with
  // it). No grammar is loaded until there is code, which is when the fence
  // line is complete. The block's own state does not tell: the half-written
  // fence is closed for display and arrives as a finished, empty block.
  const language = props.code.trim() ? props.language : PLAIN_LANGUAGE
  const [loaded, setLoaded] = useState<{
    requested: string
    language: string
    highlighter: CodeHighlighter
  }>()
  useEffect(() => {
    let active = true
    void loadCodeHighlighter(language)
      .then((result) => {
        if (active) setLoaded({ requested: language, ...result })
      })
      .catch(() => {
        /* A failed/unknown grammar remains readable plain text. */
      })
    return () => {
      active = false
    }
  }, [language])
  return loaded?.requested === language ? (
    <HighlightedCode
      {...props}
      language={loaded.language}
      highlighter={loaded.highlighter}
    />
  ) : (
    <PlainCode code={props.code} />
  )
}

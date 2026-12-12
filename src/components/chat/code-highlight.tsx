import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Fragment, jsx, jsxs } from 'react/jsx-runtime'
import { toJsxRuntime } from 'hast-util-to-jsx-runtime'
import { CodeBlockContent } from '@/components/ui/code-block'
import type { HighlightedCode } from './code-highlight-protocol'
import { highlightInWorker } from '@/components/chat/code-highlight-client'

interface CodeHighlightProps {
  code: string
  language: string
  streaming: boolean
}
/**
 * How long a streamed block waits between two highlighting passes. Each pass
 * tokenises the whole block and renders it again, so the wait grows with it
 * and a long block is not redone for every few lines that arrive.
 */
const streamingDelay = (code: string) =>
  Math.min(1000, Math.max(120, Math.round(code.length / 20)))

interface Block {
  code: string
  language: string
}

/** Keep one keyboard-scrollable viewport as the worker finishes. Only take
 * tokens from Shiki's pre > code tree, falling back to text for other shapes. */
function renderTokens({ tree }: HighlightedCode): ReactNode {
  const pre = tree.children[0]
  if (pre?.type !== 'element' || pre.tagName !== 'pre') return null
  const code = pre.children[0]
  if (code?.type !== 'element' || code.tagName !== 'code') return null
  return toJsxRuntime(
    { type: 'root', children: code.children },
    { Fragment, jsx, jsxs },
  )
}

/**
 * The last pass the worker answered for this language, or `null` while there
 * is none (or the worker gave nothing): the caller shows the code plain.
 *
 * One request per block is out at a time. What is written meanwhile is not
 * queued pass by pass: only the newest code is asked for once the answer is
 * back, so a slow worker makes passes rarer, never a backlog.
 */
function useHighlighted({
  code,
  language,
  streaming,
}: Omit<CodeHighlightProps, 'language'> & { language: string | null }) {
  const [shown, setShown] = useState<(Block & { node: ReactNode }) | null>(null)
  const work = useRef({
    mounted: false,
    /** The newest block, until it has been asked for. */
    wanted: null as Block | null,
    /** A pass is due and goes out when the answer that is out comes back. */
    due: false,
    busy: false,
    /** What the worker was last asked for. */
    asked: null as Block | null,
    timer: undefined as ReturnType<typeof setTimeout> | undefined,
    nextPassAt: 0,
  })

  useEffect(() => {
    const state = work.current
    state.mounted = true
    return () => {
      state.mounted = false
      clearTimeout(state.timer)
    }
  }, [])

  useEffect(() => {
    const state = work.current
    clearTimeout(state.timer)
    if (language === null) {
      state.wanted = null
      state.due = false
      return
    }
    // The code so far always ends with a line break, the Markdown renderer's
    // own, with the line being written before it. It is left out of a pass
    // and shown with what was written since: the next characters belong
    // before it, on the last highlighted line.
    state.wanted = {
      code: code.endsWith('\n') ? code.slice(0, -1) : code,
      language,
    }
    const pass = () => {
      const block = state.wanted
      if (!block) return
      if (state.busy) {
        state.due = true
        return
      }
      state.due = false
      state.wanted = null
      // The end of a stream asks again for the code its last pass showed.
      if (
        state.asked?.code === block.code &&
        state.asked.language === block.language
      )
        return
      state.asked = block
      state.busy = true
      void highlightInWorker(block.code, block.language).then((result) => {
        state.busy = false
        if (!state.mounted) return
        setShown({
          ...block,
          node: result && renderTokens(result),
        })
        if (state.due) pass()
      })
    }
    const delay = streaming ? streamingDelay(code) : 0
    // A finished block is highlighted at once.
    if (!delay) pass()
    else
      state.timer = setTimeout(
        () => {
          state.nextPassAt = Date.now() + delay
          pass()
        },
        Math.max(0, state.nextPassAt - Date.now()),
      )
    return () => clearTimeout(state.timer)
  }, [code, language, streaming])

  return shown?.language === language && shown.node ? shown : null
}

/**
 * Highlighting happens in a worker (`code-highlight-client`), never on the
 * main thread: the block is plain text until its colours arrive, and stays
 * plain where there is no worker or the worker fails.
 */
export function CodeHighlight(props: CodeHighlightProps) {
  // The opening fence of a streamed block arrives a few characters at a time,
  // and the start of one language is often the name of another (`typ`, on
  // the way to `typescript`, is Typst, which brings some forty grammars with
  // it). Nothing is asked for until there is code, which is when the fence
  // line is complete. The block's own state does not tell: the half-written
  // fence is closed for display and arrives as a finished, empty block.
  const language = props.code.trim() ? props.language : null
  const pass = useHighlighted({ ...props, language })
  // The token tree is cached. Only append the tail written since that pass.
  // Never combine a previous answer's highlights with a rewritten answer.
  const visible = pass && props.code.startsWith(pass.code) ? pass : null
  return (
    <CodeBlockContent className="shiki">
      {visible?.node}
      {visible ? props.code.slice(visible.code.length) : props.code}
    </CodeBlockContent>
  )
}

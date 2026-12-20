import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from 'react'
import type { Layer } from '@/api/creative-document'
import { Textarea } from '@/components/ui/textarea'
import { useText } from './common'
import { addLayer, patchLayer } from './edit-policy'
import { useSession } from './session'

export function InlineCaption({
  layer,
  input,
  finish,
}: {
  layer: Layer
  input: RefObject<HTMLTextAreaElement | null>
  finish: () => void
}) {
  const tx = useText()
  const { store } = useSession()
  const [text, update] = useState(layer.text)
  const closed = useRef(false)
  const valid =
    !!text.trim() && !text.includes('\0') && text.split('\n').length <= 11
  useLayoutEffect(() => {
    const el = input.current
    if (!el) return
    el.focus({ preventScroll: true })
    el.select()
  }, [input])
  const changed = text !== layer.text
  useEffect(() => {
    if (!changed) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [changed])
  function exit(save: boolean) {
    if (closed.current) return
    closed.current = true
    if (save && valid) {
      const state = store.getState()
      const current = state.doc.board.layers.find((l) => l.id === layer.id)
      if (!current) state.edit((doc) => addLayer(doc, { ...layer, text }))
      else if (current.text !== text)
        state.edit((doc) => ({
          document: patchLayer(doc, layer.id, { text }),
          focus: layer.id,
        }))
    }
    finish()
  }
  return (
    <>
      <Textarea
        ref={input}
        aria-label={tx('inlineEdit')}
        aria-invalid={!valid}
        variant="chat"
        className="cs-caption-input absolute resize-none overflow-auto bg-transparent p-0 whitespace-pre focus-visible:outline-2 focus-visible:outline-line-focus"
        spellCheck={false}
        wrap="off"
        value={text}
        maxLength={280}
        onChange={(e) => update(e.currentTarget.value)}
        onBlur={() => exit(true)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || e.keyCode === 229) return
          if (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey)) {
            e.preventDefault()
            e.stopPropagation()
            if (e.key === 'Escape' || valid) exit(e.key === 'Enter')
          }
        }}
      />
      <output className="cs-caption-tip">
        {tx(valid ? 'captionHelp' : 'captionLimit')}
      </output>
    </>
  )
}

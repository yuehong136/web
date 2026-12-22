import { useCallback, useRef, useState } from 'react'

// Use the available studio area after navigation and application chrome.
export const compactStage = (width: number, height: number) =>
  height > 0 && width > 0 && height < (width < 640 ? 660 : 480)

export function useStageLayout() {
  const toggle = useRef<HTMLButtonElement>(null)
  const [compact, fit] = useState(false)
  const [editor, setEditor] = useState(false)
  const root = useCallback((target: HTMLDivElement | null) => {
    if (!target) return
    const observer = new ResizeObserver(([size]) => {
      if (!size) return
      const { width, height } = size.contentRect
      const short = compactStage(width, height)
      fit(short)
      if (!short) setEditor(false)
    })
    observer.observe(target)
    return () => observer.disconnect()
  }, [])
  const remember = useCallback((node: HTMLButtonElement | null) => {
    toggle.current = node
  }, [])
  const dismiss = useCallback((node: HTMLButtonElement | null) => {
    node?.focus({ preventScroll: true })
  }, [])
  const closeEditor = () => {
    setEditor(false)
    toggle.current?.focus({ preventScroll: true })
  }
  return {
    root,
    compact,
    toggle: remember,
    dismiss,
    editor: compact && editor,
    setEditor,
    closeEditor,
  }
}

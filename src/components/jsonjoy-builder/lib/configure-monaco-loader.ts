import { loader } from '@monaco-editor/react'

let isConfigured = false

export function configureMonacoLoader() {
  if (isConfigured || typeof document === 'undefined') return

  loader.config({ paths: { vs: new URL('/vs', document.baseURI).href } })
  isConfigured = true
}

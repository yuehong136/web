import { readFileSync } from 'node:fs'
import path from 'node:path'
import { expect, it } from 'vitest'
import { ROUTES } from '@/constants'
import {
  EMBEDDED_DOCUMENT_PATHS,
  EmbeddedDocument,
  embeddedDocumentForPath,
} from '../embedded-document'
import { EMBEDDED_DOCUMENTS } from '../../../scripts/vite/embedded-documents.mjs'

it('maps the share page and the widget to their documents', () => {
  expect(embeddedDocumentForPath('/agent/share')).toBe(EmbeddedDocument.SHARE)
  expect(embeddedDocumentForPath('/chats/widget')).toBe(EmbeddedDocument.WIDGET)
  // A server that answers the directory form serves the same document.
  expect(embeddedDocumentForPath('/agent/share/')).toBe(EmbeddedDocument.SHARE)
})

it('leaves every other address to the application', () => {
  for (const pathname of [
    '/',
    '/home',
    '/agent/a1',
    '/agent/share/extra',
    '/agents',
    '/chats',
    '/chats/widget-settings',
  ])
    expect(embeddedDocumentForPath(pathname), pathname).toBeUndefined()
})

it('keeps the build documents on the addresses the router hands over', () => {
  expect(EMBEDDED_DOCUMENT_PATHS).toEqual({
    [EmbeddedDocument.SHARE]: ROUTES.AGENT_SHARE,
    [EmbeddedDocument.WIDGET]: ROUTES.CHAT_WIDGET,
  })
  // The Vite inputs, the dev/preview rewrite and the runtime agree.
  expect(Object.keys(EMBEDDED_DOCUMENTS).sort()).toEqual(
    Object.values(EMBEDDED_DOCUMENT_PATHS).sort(),
  )
  for (const [address, file] of Object.entries(EMBEDDED_DOCUMENTS)) {
    expect(file).toBe(`${address.slice(1)}/index.html`)
    const html = readFileSync(path.resolve(process.cwd(), file), 'utf8')
    const entry = embeddedDocumentForPath(address)
    expect(html).toContain(`/src/entrypoints/${entry}.tsx`)
    // Appearance is applied before the first paint, as in the application.
    expect(html).toContain('/theme-init.js')
  }
})

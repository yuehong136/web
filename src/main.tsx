import {
  ClientRuntime,
  selectApplicationRuntime,
} from '@/entrypoints/runtime-selection'
import { mountCompatibilityFailure } from '@/entrypoints/compatibility-failure'
import {
  EmbeddedDocument,
  embeddedDocumentForPath,
} from '@/entrypoints/embedded-document'
import { mountDesktopApplication } from '@/entrypoints/desktop'
import { mountWebApplication } from '@/entrypoints/web'

const protocol = window.location.protocol
const host = window.location.host
const isDesktopDocument = protocol === 'app:' && host === 'bundle'
const selection = selectApplicationRuntime({
  protocol,
  host,
  ...(isDesktopDocument ? { bridge: window.multiRagDesktop } : {}),
})

const embedded = embeddedDocumentForPath(window.location.pathname)

if (embedded && selection.runtime !== ClientRuntime.INCOMPATIBLE) {
  // The share page and the chat widget have documents of their own. A server
  // that answers their addresses with this one still gets the same page,
  // mounted the same way, without the workbench or its router. (The page is
  // imported here rather than through its entry, which stays a real entry.)
  void Promise.all([
    import('@/entrypoints/mount-embedded-page'),
    embedded === EmbeddedDocument.SHARE
      ? import('@/pages/agent/share')
      : import('@/pages/agent/share/widget'),
  ]).then(([{ mountEmbeddedPage }, page]) =>
    mountEmbeddedPage(embedded, page.default, selection.runtime),
  )
} else {
  switch (selection.runtime) {
    case ClientRuntime.WEB:
      mountWebApplication()
      break
    case ClientRuntime.DESKTOP:
      mountDesktopApplication(selection.composition)
      break
    case ClientRuntime.INCOMPATIBLE:
      mountCompatibilityFailure()
      break
  }
}

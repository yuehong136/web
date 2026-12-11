import { ROUTES } from '@/constants'

/**
 * Pages served to other sites: the shared agent page and the chat widget.
 * Each has its own HTML document and entry (`agent/share/index.html`,
 * `chats/widget/index.html`), so an iframe loads the page without the
 * workbench.
 */
export enum EmbeddedDocument {
  SHARE = 'share',
  WIDGET = 'widget',
}

export const EMBEDDED_DOCUMENT_PATHS: Readonly<
  Record<EmbeddedDocument, string>
> = Object.freeze({
  [EmbeddedDocument.SHARE]: ROUTES.AGENT_SHARE,
  [EmbeddedDocument.WIDGET]: ROUTES.CHAT_WIDGET,
})

/** The embedded document an address belongs to, if any. */
export function embeddedDocumentForPath(
  pathname: string,
): EmbeddedDocument | undefined {
  const path = pathname.replace(/\/+$/, '')
  return (Object.keys(EMBEDDED_DOCUMENT_PATHS) as EmbeddedDocument[]).find(
    (document) => EMBEDDED_DOCUMENT_PATHS[document] === path,
  )
}

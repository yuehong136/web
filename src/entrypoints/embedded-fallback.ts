import { EmbeddedDocument } from './embedded-document'
import type { ClientRuntime } from './runtime-selection'

/** Keep the two page dependency lists out of the main application entry.
 * Only legacy gateways serving index.html for a share or widget use this path. */
export async function mountEmbeddedFallback(
  embedded: EmbeddedDocument,
  runtime: ClientRuntime,
) {
  const [{ mountEmbeddedPage }, page] = await Promise.all([
    import('./mount-embedded-page'),
    embedded === EmbeddedDocument.SHARE
      ? import('@/pages/agent/share')
      : import('@/pages/agent/share/widget'),
  ])
  mountEmbeddedPage(embedded, page.default, runtime)
}

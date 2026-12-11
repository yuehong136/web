import path from 'node:path'

/**
 * The pages served to other sites and the HTML document each one has, keyed
 * by address. `src/entrypoints/embedded-document.ts` holds the same two
 * addresses for the browser.
 */
export const EMBEDDED_DOCUMENTS = Object.freeze({
  '/agent/share': 'agent/share/index.html',
  '/chats/widget': 'chats/widget/index.html',
})

/** Rollup `input` for the application document and the embedded ones. */
export function documentInputs(projectDir) {
  return {
    index: path.resolve(projectDir, 'index.html'),
    ...Object.fromEntries(
      Object.values(EMBEDDED_DOCUMENTS).map((file) => [
        file.replace(/\/index\.html$/, '').replaceAll('/', '-'),
        path.resolve(projectDir, file),
      ]),
    ),
  }
}

function rewriteEmbeddedDocument(req, _res, next) {
  const [pathname, query = ''] = (req.url ?? '').split('?')
  const file = EMBEDDED_DOCUMENTS[pathname.replace(/\/+$/, '')]
  if (file) req.url = `/${file}${query ? `?${query}` : ''}`
  next()
}

/**
 * Serves each embedded page's own document at its address in `vite` and
 * `vite preview`. A static host does the same when it serves a directory's
 * `index.html` for the directory's address (nginx `try_files $uri $uri/
 * /index.html`); a host that answers with the application's document instead
 * still works, because `src/main.tsx` hands the page over.
 */
export function embeddedDocumentsPlugin() {
  return {
    name: 'embedded-documents',
    configureServer(server) {
      server.middlewares.use(rewriteEmbeddedDocument)
    },
    configurePreviewServer(server) {
      server.middlewares.use(rewriteEmbeddedDocument)
    },
  }
}

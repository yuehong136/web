import type {
  HighlightRequest,
  HighlightResponse,
} from '@/components/chat/code-highlight-protocol'
import { highlightCode } from '@/components/chat/code-highlighter'

// Syntax highlighting off the main thread. The first block in a language
// converts that grammar's patterns and compiles them, some 200 ms in one
// piece that cannot be cut; here it delays colours, not the page.
// Typed by hand: the app is compiled against the DOM, not the worker library.
const scope = self as unknown as {
  onmessage: ((event: MessageEvent<HighlightRequest>) => void) | null
  postMessage(response: HighlightResponse): void
}

scope.onmessage = ({ data: { id, code, language } }) => {
  void highlightCode(code, language).then(
    (highlighted) => scope.postMessage({ id, ...highlighted }),
    (error: unknown) =>
      scope.postMessage({
        id,
        error: error instanceof Error ? error.message : String(error),
      }),
  )
}

import AgentWidgetPage from '@/pages/agent/share/widget'
import { EmbeddedDocument } from './embedded-document'
import { mountEmbeddedPage } from './mount-embedded-page'

/** Entry of `chats/widget/index.html`: the chat widget. */
mountEmbeddedPage(EmbeddedDocument.WIDGET, AgentWidgetPage)

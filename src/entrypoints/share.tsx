import AgentSharePage from '@/pages/agent/share'
import { EmbeddedDocument } from './embedded-document'
import { mountEmbeddedPage } from './mount-embedded-page'

/** Entry of `agent/share/index.html`: the shared agent page. */
mountEmbeddedPage(EmbeddedDocument.SHARE, AgentSharePage)

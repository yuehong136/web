import { v4 as uuidv4 } from 'uuid'
import { resolveHomeModelIdentity } from './model-identity'
import type { MyLLMProvider } from '@/stores/model'
import type { UploadedFileInfo, UploadFile } from '@/config/chat'
import i18n from '@/locales/i18n'
import {
  createContextManifest,
  type ContextResource,
  type WorkspaceScope,
} from '@/lib/ai-workspace/contracts'
import type { DialogApp } from '@/types/api'
import type { MCPServer } from '@/types/mcp'
import type { ChatMessage } from '@/pages/home/types'
export interface HomeContextSelection {
  selectedApp?: DialogApp | null
  modelProviders?: MyLLMProvider
  selectedModelId: string
  selectedMCPIds: readonly string[]
  selectedMCPServers?: readonly MCPServer[]
}

/** Do not retain upload objects, preview URLs or local paths with a turn. */
export type HomeTurnFile = Pick<UploadedFileInfo, 'id' | 'name'>
interface ContextFile extends HomeTurnFile {
  availability?: ContextResource['availability']
}

/** Draft actions use stable client IDs, even for uploads without a server ID. */
export function draftContextFiles(files: readonly UploadFile[]): ContextFile[] {
  return files.map(({ uid, name, status }) => ({
    id: uid,
    name,
    availability:
      status === 'error' ? 'failed' : status === 'done' ? 'ready' : 'preparing',
  }))
}

/** Mirror the two real transports: app configuration or explicit model/MCP IDs. */
export function getHomeContextResources({
  selectedApp,
  modelProviders = {},
  selectedModelId,
  selectedMCPIds,
  selectedMCPServers = [],
  files = [],
}: HomeContextSelection & {
  files?: readonly ContextFile[]
}): ContextResource[] {
  const resources: ContextResource[] = []
  const add = (
    kind: ContextResource['kind'],
    id: string | undefined,
    label: string | undefined,
    origin: ContextResource['origin'],
  ) => {
    const identity =
      kind === 'model'
        ? resolveHomeModelIdentity(modelProviders, id)
        : undefined
    if (id)
      resources.push({
        kind,
        id,
        label: identity
          ? (identity.label ?? i18n.t('common.modelPicker.savedModel'))
          : label || id,
        ...(identity?.provider ? { provider: identity.provider } : {}),
        // Configuration and cached tool names are not live availability probes.
        availability: 'unknown',
        origin,
      })
  }
  if (selectedApp) {
    add('app', selectedApp.id, selectedApp.name, 'turn')
    add('model', selectedApp.llm_id, selectedApp.llm_id, 'inherited')
    const ids = selectedApp.dataset_ids ?? selectedApp.kb_ids ?? []
    ids.forEach((id, index) =>
      add('knowledgeBase', id, selectedApp.kb_names?.[index], 'inherited'),
    )
  } else {
    add('model', selectedModelId, selectedModelId, 'turn')
    for (const id of new Set(selectedMCPIds)) {
      const server = selectedMCPServers.find((item) => item.id === id)
      add('tool', id, server?.name, 'turn')
    }
    for (const file of files) {
      resources.push({
        kind: 'file',
        id: file.id,
        label: file.name,
        origin: 'turn',
        availability: file.availability ?? 'ready',
      })
    }
  }
  return resources
}

/** An answer is named after its question, here and when it is read back. */
export const answerIdOf = (questionId: string) => `${questionId}-answer`

/** A turn owns its context snapshot; API serializers explicitly persist model attribution only. */
export function createHomeTurn({
  askedAgain,
  content,
  scope,
  resources,
}: {
  /** The id of a question that is asked again: the server knows its turn by it. */
  askedAgain?: string
  content: string
  scope: WorkspaceScope
  resources: readonly ContextResource[]
}): { userMessage: ChatMessage; assistantMessage: ChatMessage } {
  const questionId = askedAgain ?? uuidv4()
  // Another answer to the same question is not the one it replaces.
  const assistantId = askedAgain ? uuidv4() : answerIdOf(questionId)
  const contextManifest = createContextManifest({
    scope,
    messageId: assistantId,
    stage: 'submitted',
    resources,
  })
  const model = resources.find((resource) => resource.kind === 'model')
  const modelIdentity = model
    ? { reference: model.id, label: model.label, provider: model.provider }
    : undefined
  const timestamp = new Date().toISOString()
  return {
    userMessage: {
      id: questionId,
      role: 'user',
      content: content.trim(),
      timestamp,
      contextManifest,
      modelIdentity,
    },
    assistantMessage: {
      id: assistantId,
      role: 'assistant',
      content: '',
      timestamp,
      references: [],
      thinking: '',
      timelineNodes: [],
      isStreaming: true,
      contextManifest,
      modelIdentity,
    },
  }
}

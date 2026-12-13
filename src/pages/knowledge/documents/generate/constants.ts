import { GenerateTaskType, GenerateTaskStatus } from '@/hooks/use-generate-task'

export const TASK_TYPE_CONFIG = {
  [GenerateTaskType.GraphRAG]: {
    labelKey: 'knowledge.documents.generate.types.graph.label',
    descriptionKey: 'knowledge.documents.generate.types.graph.description',
    icon: 'Network' as const,
  },
  [GenerateTaskType.Raptor]: {
    labelKey: 'knowledge.documents.generate.types.raptor.label',
    descriptionKey: 'knowledge.documents.generate.types.raptor.description',
    icon: 'TreePine' as const,
  },
} as const

export const TASK_STATUS_CONFIG = {
  [GenerateTaskStatus.Start]: {
    textKey: 'knowledge.documents.generate.status.start',
    actionTextKey: 'knowledge.documents.generate.action.start',
    textClass: 'text-neutral-fg',
  },
  [GenerateTaskStatus.Running]: {
    textKey: 'knowledge.documents.generate.status.running',
    actionTextKey: 'knowledge.documents.generate.action.running',
    textClass: 'text-ai-fg',
  },
  [GenerateTaskStatus.Completed]: {
    textKey: 'knowledge.documents.generate.status.completed',
    actionTextKey: 'knowledge.documents.generate.action.completed',
    textClass: 'text-success-fg',
  },
  [GenerateTaskStatus.Failed]: {
    textKey: 'knowledge.documents.generate.status.failed',
    actionTextKey: 'knowledge.documents.generate.action.failed',
    textClass: 'text-danger-fg',
  },
} as const

export type KnowledgePermission = 'me' | 'team'

export interface CreateKnowledgeFormValues {
  name: string
  description: string
  language: string
  permission: KnowledgePermission
  parseType: 1 | 2
  parser_id: string
  pipeline_id: string
  embd_id: string
}

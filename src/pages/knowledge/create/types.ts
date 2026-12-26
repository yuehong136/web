export type KnowledgePermission = 'me' | 'team'

export interface CreateKnowledgeFormValues {
  name: string
  description: string
  language: string
  permission: KnowledgePermission
  parser_id: string
  embd_id: string
}

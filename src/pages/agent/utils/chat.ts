export interface IMessage {
  id: string
  role: string
  content?: string
  reference?: IReference
  [key: string]: any
}

export interface IReference {
  doc_aggs?: any[]
  chunks?: any[]
  total?: number
}

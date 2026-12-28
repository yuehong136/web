import { ROUTES } from '@/constants'

/** Where the knowledge graph of a whole knowledge base is built and read. */
export const datasetGraphPath = (id: string) =>
  `${ROUTES.KNOWLEDGE}/${encodeURIComponent(id)}/compilation?view=structure&kind=graph`

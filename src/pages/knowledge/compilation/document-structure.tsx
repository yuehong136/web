import { GraphSearch, useGraphSearch } from './graph-search'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { APIError } from '@/api/client'
import {
  compilationAPI,
  RAPTOR_DATASET_DOC,
  type StructureGraph,
} from '@/api/knowledge-compilation'
import { knowledgeDocumentAPI } from '@/api/knowledge-documents'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { SelectWithSearch } from '@/components/ui/select-with-search'
import { compilationKeys } from '@/hooks/use-knowledge-compilation'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { Representation } from './representation'
import { Feedback, Links } from './common'

interface Scope {
  id: string
  doc: string
}

function SourceChunk({ id, doc, source }: { source: string } & Scope) {
  const { t } = useTranslation()
  const chunk = useQuery({
    queryKey: compilationKeys.result(id, 'source', doc, source),
    queryFn: async () => {
      const list = await knowledgeDocumentAPI.listChunks({
        kb_id: id,
        doc_id: doc,
        id: source,
        page: 1,
        size: 1,
      })
      const match = list.chunks.find(
        (item) => item.doc_id === doc && item.chunk_id === source,
      )
      if (!match || list.doc.kb_id !== id || list.doc.id !== doc)
        throw new APIError(404, 'NOT_FOUND', 'No matching source')
      return match.content_with_weight
    },
    retry: false,
    gcTime: 0,
  })
  if (chunk.error)
    return <Feedback error={chunk.error} retry={() => void chunk.refetch()} />
  return (
    <p className="max-h-64 overflow-auto whitespace-pre-wrap">
      {chunk.isPending ? t('knowledge.common.loading') : chunk.data}
    </p>
  )
}

function RaptorTree({ id, doc, graph }: Scope & { graph: StructureGraph }) {
  const { t } = useTranslation()
  const panel = useRef<HTMLDivElement>(null)
  const [chosen, select] = useState('')
  const nodes = new Map(
    graph.entities.filter((n) => n.id).map((n) => [n.id!, n]),
  )
  const incoming = new Set(graph.relations.map((link) => link.to))
  const current =
    nodes.get(chosen) ??
    graph.entities.find((n) => n.id && !incoming.has(n.id)) ??
    graph.entities[0]
  if (!current?.id) return <Links graph={graph} />
  const navigate = (target: string) => {
    select(target)
  }
  return (
    <div
      ref={panel}
      role="group"
      aria-label={current.name}
      tabIndex={-1}
      className="grid min-w-0 gap-space-sm text-sm break-words focus-ring"
    >
      <SelectWithSearch
        ariaLabel={t('knowledge.compilation.treeNode')}
        value={current.id}
        onChange={navigate}
        options={Array.from(nodes, ([value, node]) => ({
          value,
          label: node.name,
        }))}
      />
      {current.description && (
        <p className="whitespace-pre-wrap">{current.description}</p>
      )}
      {(['from', 'to'] as const).map((end) => {
        const adjacent = graph.relations.filter(
          (edge) =>
            edge[end === 'from' ? 'to' : 'from'] === current.id &&
            nodes.has(edge[end]),
        )
        return (
          adjacent.length > 0 && (
            <div key={end}>
              <strong>
                {end === 'from'
                  ? t('knowledge.compilation.treeParent')
                  : t('knowledge.compilation.treeChildren')}
              </strong>
              <ul className="max-h-64 overflow-auto border-l border-line pl-space-sm">
                {adjacent.map((edge) => (
                  <li key={edge[end]}>
                    <button
                      type="button"
                      className="cursor-pointer text-left text-accent-fg focus-ring hover:underline"
                      onClick={() => {
                        navigate(edge[end])
                        panel.current?.focus()
                      }}
                    >
                      {nodes.get(edge[end])?.name}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )
        )
      })}
      <SourceLinks
        key={current.id}
        id={id}
        doc={doc}
        ids={current.source_chunk_ids}
      />
    </div>
  )
}

function SourceLinks({ id, doc, ids }: { ids?: string[] } & Scope) {
  const { t } = useTranslation()
  const [source, preview] = useState('')
  const sources = [...new Set(ids?.filter(Boolean))]
  if (doc === RAPTOR_DATASET_DOC || !sources.length) return null
  return (
    <>
      <div className="flex max-h-64 flex-wrap gap-space-xs overflow-auto">
        {sources.map((chunk, index) => (
          <Button
            key={chunk}
            type="button"
            size="sm"
            variant="outline"
            aria-expanded={source === chunk}
            onClick={() => preview(source === chunk ? '' : chunk)}
          >
            {t('knowledge.compilation.treeSource', { number: index + 1 })}
          </Button>
        ))}
      </div>
      {source && sources.includes(source) && (
        <SourceChunk id={id} doc={doc} source={source} />
      )}
    </>
  )
}

export function DocumentStructure({
  id,
  doc,
  label,
  run,
}: Scope & { label: string; run: string }) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const [confirm, ask] = useState(false)
  const key = compilationKeys.result(id, 'structure', doc)
  const filter = useGraphSearch(JSON.stringify([id, doc, run]))
  const structure = useQuery({
    queryKey: [...key, run, filter.keywords],
    gcTime: 0,
    queryFn: ({ signal }) =>
      compilationAPI.structure(id, doc, filter.keywords, signal),
    retry: false,
  })
  const remove = useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: () => compilationAPI.deleteRaptorTree(id, doc),
    onSuccess: async () => {
      ask(false)
      await client.cancelQueries({ queryKey: key })
      client.setQueriesData<{ templates: StructureGraph[] }>(
        { queryKey: key },
        (old) =>
          old && {
            templates: old.templates.filter(
              (graph) => graph.template_id !== 'raptor',
            ),
          },
      )
      await client.invalidateQueries({ queryKey: key })
    },
  })
  const aggregate = doc === RAPTOR_DATASET_DOC
  return (
    <>
      <div className="flex items-center justify-between border-t border-line pt-space-base">
        <h3 className="font-medium">
          {aggregate ? label : t('knowledge.compilation.file')}
        </h3>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => void structure.refetch()}
        >
          {t('knowledge.common.refresh')}
        </Button>
      </div>
      {!aggregate && <GraphSearch filter={filter} />}
      <Feedback
        error={structure.error}
        retry={() => void structure.refetch()}
      />
      {structure.isPending && t('knowledge.common.loading')}
      {structure.isSuccess && structure.data.templates.length === 0 && (
        <p className="text-fg-subtle">
          {filter.keywords
            ? t('knowledge.compilation.graphNoMatch')
            : t('knowledge.compilation.empty')}
        </p>
      )}
      {structure.isSuccess &&
        structure.data.templates.map((graph) => {
          const tree = graph.template_id === 'raptor' && graph.kind === 'raptor'
          return (
            <section
              key={graph.template_id}
              className="min-w-0 space-y-space-sm"
            >
              <h4>{graph.template_name}</h4>
              {tree ? (
                <>
                  <RaptorTree graph={graph} id={id} doc={doc} />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      remove.reset()
                      ask(true)
                    }}
                  >
                    {t('knowledge.compilation.treeDelete')}
                  </Button>
                  <ConfirmDialog
                    open={confirm}
                    onOpenChange={ask}
                    pending={remove.isPending}
                    variant="destructive"
                    title={t('knowledge.compilation.treeDelete')}
                    description={t('knowledge.compilation.treeNote')}
                    confirmLabel={t('common.delete')}
                    onConfirm={() => remove.mutate()}
                  >
                    {label}
                    <Feedback error={remove.error} />
                  </ConfirmDialog>
                </>
              ) : (
                <Representation
                  key={JSON.stringify([
                    id,
                    doc,
                    graph.template_id,
                    graph.kind,
                    filter.keywords,
                  ])}
                  graph={graph}
                  kind={graph.kind}
                  details={(node) => (
                    <SourceLinks
                      id={id}
                      doc={doc}
                      ids={node.source_chunk_ids}
                    />
                  )}
                />
              )}
            </section>
          )
        })}
    </>
  )
}

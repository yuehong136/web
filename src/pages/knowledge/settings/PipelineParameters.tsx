import { lazy, Suspense, useId, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useFormContext, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { knowledgeAPI } from '@/api/knowledge'
import { isBuiltinParser } from '@/types/document-parser'
import { agentAPI } from '@/api/agent'
import { isRecord } from '@/components/knowledge/document-parser/draft'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { documentParserPipelineKeys } from '@/hooks/use-document-parser-pipelines'
import { TagSource } from '@/pages/agent/form/extractor/tag-source'
import type { KnowledgeSettingsFormData } from '@/types/knowledge-form'
import {
  changePipelineSetting,
  pipelineNodes,
  updateOperator,
  type PipelineNode,
  type NodeValues,
} from './pipeline-parameters'

const PipelineOperatorDialog = lazy(() => import('./PipelineOperatorDialog'))
const operatorLabels = {
  parser: 'flow.parser',
  tokenchunker: 'flow.tokenChunker',
  titlechunker: 'flow.titleChunker',
  extractor: 'flow.extractor',
  tokenizer: 'flow.tokenizer',
} as const

type Props = {
  datasetId: string
  pipelineId: string
  tenantId: string
  actorKey: number
  documentId?: string
  builtin?: boolean
  stored?: NodeValues
  disabled: boolean
}

export function PipelineParameters({
  datasetId,
  pipelineId,
  tenantId,
  actorKey,
  stored,
  documentId,
  builtin = false,
  disabled,
}: Props) {
  const { t } = useTranslation()
  const form = useFormContext<KnowledgeSettingsFormData>()
  const edits = useWatch({ control: form.control, name: 'pipeline_edits' })
  const patch = edits?.pipelineId === pipelineId ? edits.patch : {}
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<string>()
  const detail = useQuery({
    queryKey: [
      ...documentParserPipelineKeys.scope(actorKey, datasetId, tenantId),
      'parameters',
      pipelineId,
      ...(documentId ? [documentId, builtin] : []),
    ],
    enabled:
      open &&
      Boolean(tenantId && datasetId) &&
      (builtin
        ? isBuiltinParser(pipelineId)
        : /^[0-9a-f]{32}$/.test(pipelineId)),
    retry: false,
    queryFn: async ({ signal }) => {
      if (builtin)
        return knowledgeAPI.knowledgeBase.builtinPipeline(pipelineId, signal)
      const canvas = await agentAPI.fetchAgent(pipelineId)
      if (
        canvas.id !== pipelineId ||
        (canvas.tenant_id ?? canvas.user_id) !== tenantId ||
        canvas.canvas_category !== 'dataflow_canvas'
      )
        throw new Error('Unexpected dataset pipeline')
      const dsl = canvas.dsl
      const graph = isRecord(dsl) && isRecord(dsl.dsl) ? dsl.dsl : dsl
      if (!isRecord(graph) || !isRecord(graph.components))
        throw new Error('Invalid pipeline definition')
      return dsl
    },
  })
  const nodes = pipelineNodes(
    detail.data,
    stored,
    builtin ? pipelineId : undefined,
  )
  const prefix = 'knowledge.settings.fields'
  const instance = useId()
  const change = (
    id: string,
    field: string,
    value: number | boolean | string,
    original: number | boolean | string,
    family?: string,
  ) => {
    const next = changePipelineSetting(
      form.getValues('pipeline_edits'),
      pipelineId,
      id,
      family,
      field,
      value,
      original,
    )
    form.setValue('pipeline_edits', next, { shouldDirty: true })
  }
  function controls({ id, name, params, writable }: PipelineNode) {
    function numeric(
      field: string,
      label: string,
      fallback: number,
      min: number,
      max: number,
      step = 1,
    ) {
      if (writable && !writable.has(field)) return null
      const saved = params[field]
      const original =
        typeof saved === 'number' && Number.isFinite(saved) ? saved : fallback
      const value = patch[id]?.[field]
      const inputId = `${instance}-${id}-${field}`
      return (
        <Label
          key={field}
          htmlFor={inputId}
          className="flex items-center justify-between gap-space-sm text-sm"
        >
          {label}
          <Input
            type="number"
            id={inputId}
            className="w-24 shrink-0"
            min={min}
            max={max}
            step={step}
            required
            disabled={disabled}
            value={typeof value === 'number' ? value : original}
            onChange={(event) => {
              const input = event.currentTarget
              if (input.validity.valid)
                change(id, field, input.valueAsNumber, original)
            }}
          />
        </Label>
      )
    }
    switch (name) {
      case 'extractor': {
        const original =
          typeof params.tag_file_id === 'string' ? params.tag_file_id : ''
        const selected = patch[id]?.tag_file_id
        return [
          numeric('auto_keywords', t(`${prefix}.autoKeywords`), 0, 0, 32),
          numeric('auto_questions', t(`${prefix}.autoQuestions`), 0, 0, 10),
          numeric(
            'auto_tags',
            t('flow.extractorTagCount'),
            0,
            0,
            Number.MAX_SAFE_INTEGER,
          ),
          (!writable || writable.has('tag_file_id')) && (
            <TagSource
              key="tag_file_id"
              value={typeof selected === 'string' ? selected : original}
              disabled={disabled}
              onChange={(fileId) => change(id, 'tag_file_id', fileId, original)}
            />
          ),
        ]
      }
      case 'tokenchunker':
        return [
          numeric('chunk_token_size', t(`${prefix}.maxToken`), 512, 1, 8192),
        ]
      case 'tokenizer':
        return [
          numeric(
            'filename_embd_weight',
            t(`${prefix}.pipelineFilenameWeight`),
            0.1,
            0,
            1,
            0.01,
          ),
        ]
      case 'parser':
        return ['pdf', 'doc', 'docx', 'html', 'markdown'].flatMap((family) => {
          if (writable && !writable.has(family)) return []
          const saved = params[family]
          if (!isRecord(saved)) return []
          const modified = patch[id]?.[family]
          return (
            family === 'markdown'
              ? ['remove_toc']
              : ['remove_toc', 'remove_header_footer']
          ).map((field) => {
            const original =
              saved[field] === true ||
              saved[field] === 1 ||
              saved[field] === 'true'
            const value = isRecord(modified) ? modified[field] : undefined
            const inputId = `${instance}-${id}-${family}-${field}`
            const label =
              field === 'remove_toc'
                ? t(`${prefix}.pipelineRemoveToc`)
                : t(`${prefix}.pipelineRemoveHeaders`)
            return (
              <Label
                key={family + field}
                htmlFor={inputId}
                className="flex items-center justify-between gap-space-sm text-sm"
              >
                {family.toUpperCase()} · {label}
                <Switch
                  id={inputId}
                  disabled={disabled}
                  checked={typeof value === 'boolean' ? value : original}
                  onCheckedChange={(checked) =>
                    change(id, field, checked, original, family)
                  }
                />
              </Label>
            )
          })
        })
      default:
        return []
    }
  }
  const active = nodes.find((node) => node.id === editing)
  const sections = nodes.map((node) => {
    const label = t(operatorLabels[node.name])
    return (
      <fieldset
        key={node.id}
        className="min-w-0 space-y-space-sm border-t border-line-subtle pt-space-sm"
      >
        <legend className="sr-only">
          {label} · {node.id}
        </legend>
        <div className="flex items-center justify-between gap-space-sm">
          <div className="min-w-0">
            <p className="text-sm font-medium">{label}</p>
            <p className="text-xs break-all text-fg-muted">{node.id}</p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled || detail.isFetching}
            aria-label={[t('common.edit'), label, node.id].join(' ')}
            onClick={() => setEditing(node.id)}
          >
            {t('common.edit')}
          </Button>
        </div>
        {controls(node)}
      </fieldset>
    )
  })
  return (
    <details
      className="rounded-lg border border-line-subtle p-space-md"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="cursor-pointer text-sm font-medium">
        {t(`${prefix}.pipelineParameters`)}
      </summary>
      {open && (
        <div className="mt-space-md space-y-space-md">
          <p className="text-xs text-fg-muted">
            {t(
              documentId
                ? `${prefix}.documentPipelineParametersHint`
                : `${prefix}.pipelineParametersHint`,
            )}
          </p>
          {detail.isError ? (
            <div role="alert" className="space-y-space-sm text-sm">
              <p>{t(`${prefix}.pipelineParametersError`)}</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={disabled || detail.isFetching}
                onClick={() => void detail.refetch()}
              >
                {t('common.retry')}
              </Button>
            </div>
          ) : detail.isPending ? (
            <output>{t(`${prefix}.loading`)}</output>
          ) : sections.length ? (
            <>
              {sections}
              {active && !disabled && (
                <Suspense fallback={<output>{t(`${prefix}.loading`)}</output>}>
                  <PipelineOperatorDialog
                    key={active.id}
                    node={active}
                    patch={patch[active.id]}
                    label={t(operatorLabels[active.name])}
                    close={() => setEditing(undefined)}
                    apply={(initial, values) => {
                      const next = updateOperator(
                        form.getValues('pipeline_edits'),
                        pipelineId,
                        active,
                        initial,
                        values,
                      )
                      form.setValue('pipeline_edits', next, {
                        shouldDirty: true,
                      })
                    }}
                  />
                </Suspense>
              )}
            </>
          ) : (
            <p className="text-sm text-fg-muted">
              {t(`${prefix}.pipelineParametersEmpty`)}
            </p>
          )}
        </div>
      )}
    </details>
  )
}

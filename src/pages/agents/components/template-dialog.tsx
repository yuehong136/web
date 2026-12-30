import { useMemo, useRef, useState } from 'react'
import lowerFirst from 'lodash/lowerFirst.js'
import { BookOpen, CircleCheck, KeyRound } from 'lucide-react'
import { useNavigate } from 'react-router'
import { useTranslation } from 'react-i18next'
import { CreateDialog } from '@/components/patterns/create-dialog'
import { ResourceChip } from '@/components/patterns/resource-card'
import { Input } from '@/components/ui/input'
import { ModelSelect } from '@/components/models/model-select'
import { modelOptions } from '@/components/models/model-select-options'
import { useFetchMyLLMs } from '@/hooks/use-llm-request'
import { useModelOwner } from '@/hooks/model-owner'
import { useAuthStore } from '@/stores/auth'
import {
  bindTemplateModels,
  eligibleProviders,
  type ModelSelection,
  templateModelRequirements,
} from '../template-model-binding'
import { useSetAgent } from '@/hooks/use-agent-request'
import {
  buildAgentCanvasPath,
  resolveCanvasCategory,
  resolveLocalizedText,
} from '@/lib/agent'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { OperatorTile } from '@/pages/agent/operator-icon'
import { getOperatorDefinition } from '@/pages/agent/operators'
import type { AgentTemplate } from '@/types/agent'
import { storedLabel, typeName } from '../agent-identity'
import { templateContents, type TemplateStep } from '../template-contents'
import { isNameTaken, useAgentName } from './create-agent-dialog'
import { resolveTemplateKind } from './template-kind'
import { TemplateCategoryMark } from './template-tile'
import './template-dialog.css'

/** The canvas in small: every step where it stands, with what follows it. */
function Diagram({
  steps,
  links,
  active,
}: Pick<ReturnType<typeof templateContents>, 'steps' | 'links'> & {
  active?: string
}) {
  return (
    <div aria-hidden="true" className="template-diagram">
      <div>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          {links.map(({ from, to }, index) => {
            const bend = Math.max(Math.abs(to.x - from.x) / 2, 4)
            return (
              <path
                key={index}
                data-active={
                  active === from.id || active === to.id || undefined
                }
                d={`M${from.x} ${from.y}C${from.x + bend} ${from.y} ${to.x - bend} ${to.y} ${to.x} ${to.y}`}
              />
            )
          })}
        </svg>
        {steps.map((step) => (
          <span
            key={step.id}
            data-active={active === step.id || undefined}
            style={{ insetInlineStart: `${step.x}%`, top: `${step.y}%` }}
          >
            <OperatorTile name={step.operator} size="md" />
          </span>
        ))}
      </div>
    </div>
  )
}

/**
 * What a template contains, and the way to an agent of one's own made from
 * it. Shared by the template gallery and the Studio's template row.
 */
interface DialogProps {
  template: AgentTemplate
  onClose: () => void
}

export function TemplateDialog(props: DialogProps) {
  const actor = useAuthStore((state) => state.user)
  const owner = useModelOwner()
  const key = JSON.stringify([
    props.template.id,
    actor?.id,
    actor?.tenant_id,
    ...owner.key,
  ])
  return templateModelRequirements(props.template.dsl).length ? (
    <TemplateWithModels key={key} {...props} />
  ) : (
    <TemplateCopy key={key} {...props} />
  )
}

function TemplateWithModels(props: DialogProps) {
  const catalog = useFetchMyLLMs({ staleTime: 0, refetchOnWindowFocus: true })
  return <TemplateCopy {...props} catalog={catalog} />
}

function TemplateCopy({
  template,
  onClose,
  catalog,
}: DialogProps & { catalog?: ReturnType<typeof useFetchMyLLMs> }) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const setAgent = useSetAgent({
    showToast: false,
    errorFeedback: MutationErrorFeedback.Local,
  })
  const title = resolveLocalizedText(template.title, '', i18n.language)
  const description = resolveLocalizedText(
    template.description,
    '',
    i18n.language,
  )
  const kind = resolveTemplateKind(template)
  const { steps, links, needs, requirements } = useMemo(
    () => templateContents(template),
    [template],
  )
  const [selection, setSelection] = useState<ModelSelection>({})
  const pickers = requirements.map((need) => {
    const { kind } = need
    const { options, knownOptions } = modelOptions(
      eligibleProviders(catalog?.myLLMs ?? {}, need),
    )
    const choice = selection[kind]
    const value = options.some((group) =>
      group.options.some((row) => row.value === choice),
    )
      ? choice
      : ''
    const label =
      kind === 'chat'
        ? t('agents.templatesPage.preview.chat')
        : t('agents.templatesPage.preview.vision')
    return { ...need, options, knownOptions, label, value }
  })
  const ready =
    Boolean(template.dsl) &&
    !catalog?.isLoading &&
    !catalog?.isError &&
    pickers.every((p) => p.value)
  const [active, setActive] = useState<string>()
  const { name, setProblem, field } = useAgentName(title)
  const nameField = useRef<HTMLInputElement>(null)
  const [failed, setFailed] = useState(false)

  const list = (values: string[]) =>
    new Intl.ListFormat(i18n.language).format(values)
  const operatorName = (operator: string) =>
    t(
      getOperatorDefinition(operator)?.nameKey ??
        `flow.${lowerFirst(operator)}`,
      operator,
    )
  const labelOf = (step: TemplateStep) =>
    step.name && step.name.toLowerCase() !== step.operator.toLowerCase()
      ? step.name
      : operatorName(step.operator)

  const submit = async () => {
    if (!ready || !template.dsl || setAgent.isLoading) return
    setFailed(false)
    if (!name) {
      setProblem('required')
      return
    }
    const category = resolveCanvasCategory(kind)
    try {
      const flow = await setAgent.setAgent({
        title: name,
        canvas_category: category,
        avatar: template.avatar,
        description,
        dsl: bindTemplateModels(template.dsl, selection),
      })
      onClose()
      navigate(buildAgentCanvasPath(flow.id, category))
    } catch (error) {
      if (isNameTaken(error)) setProblem('taken')
      else setFailed(true)
    }
  }

  const todo = [
    needs.datasets.length
      ? {
          icon: <BookOpen />,
          text: t('agents.templatesPage.preview.dataset', {
            names: list(needs.datasets),
          }),
        }
      : undefined,
    needs.keys.length
      ? {
          icon: <KeyRound />,
          text: t('agents.templatesPage.preview.key', {
            names: list(needs.keys.map(operatorName)),
          }),
        }
      : undefined,
  ].filter((item) => item !== undefined)

  return (
    <CreateDialog
      modal
      size="xl"
      onClose={onClose}
      title={title || t('agents.unnamedTemplate')}
      description={description || t('agents.templateDescriptionFallback')}
      submitLabel={t('agents.createFromTemplate')}
      pending={setAgent.isLoading}
      submitDisabled={!ready}
      initialFocus={nameField}
      onSubmit={() => void submit()}
      error={failed ? t('agents.createFailed') : undefined}
    >
      <div className="template-dialog">
        <div className="flex min-w-0 flex-col gap-space-base">
          <Diagram steps={steps} links={links} active={active} />
          <section
            aria-label={t('agents.templatesPage.preview.steps', {
              count: steps.length,
            })}
          >
            <h3 className="mb-space-xs text-xs font-medium text-fg-subtle">
              {t('agents.templatesPage.preview.steps', {
                count: steps.length,
              })}
            </h3>
            <ol className="template-steps">
              {steps.map((step) => {
                const label = labelOf(step)
                const operator = operatorName(step.operator)
                return (
                  <li
                    key={step.id}
                    onPointerEnter={() => setActive(step.id)}
                    onPointerLeave={() => setActive(undefined)}
                  >
                    <OperatorTile name={step.operator} size="md" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm" title={label}>
                        {label}
                      </span>
                      {label !== operator || step.tools.length ? (
                        <span className="block truncate text-xs text-fg-subtle">
                          {[
                            label === operator ? '' : operator,
                            step.tools.length
                              ? t('agents.templatesPage.preview.tools', {
                                  names: list(step.tools.map(operatorName)),
                                })
                              : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      ) : null}
                    </span>
                  </li>
                )
              })}
            </ol>
          </section>
        </div>
        <div className="flex min-w-0 flex-col gap-space-lg">
          <div className="flex flex-wrap gap-space-xs">
            <ResourceChip>{typeName(t, kind)}</ResourceChip>
            {storedLabel(template) ? (
              <TemplateCategoryMark
                template={template}
                label={typeName(t, storedLabel(template))}
              />
            ) : null}
          </div>
          {pickers.map(
            ({ kind, label, value, count, tools, options, knownOptions }) => (
              <section key={kind} className="template-model-field">
                <div className="flex flex-wrap items-baseline justify-between gap-space-xs">
                  <h3 className="text-sm font-medium text-fg">{label}</h3>
                  <span className="text-xs text-fg-subtle">
                    {t('agents.templatesPage.preview.steps', { count })}
                  </span>
                </div>
                <ModelSelect
                  ariaLabel={label}
                  value={value ?? ''}
                  options={options}
                  knownOptions={knownOptions}
                  loading={catalog?.isLoading}
                  error={catalog?.isError}
                  onRetry={catalog?.refetch}
                  onChange={(next) =>
                    setSelection((current) => ({ ...current, [kind]: next }))
                  }
                  placeholder={t('agents.templatesPage.preview.chooseModel')}
                  allowClear
                />
                <p className="text-xs text-fg-muted">
                  {!catalog?.isLoading &&
                  !catalog?.isError &&
                  options.length === 0
                    ? t('agents.templatesPage.preview.noModel')
                    : tools
                      ? t('agents.templatesPage.preview.toolModel')
                      : t('agents.templatesPage.preview.model', { count })}
                </p>
              </section>
            ),
          )}
          <section hidden={todo.length === 0 && !ready}>
            <h3 className="mb-space-sm text-sm font-medium text-fg">
              {t('agents.templatesPage.preview.needs')}
            </h3>
            <ul className="flex flex-col gap-space-sm text-sm text-fg-muted [&_svg]:mt-0.5 [&_svg]:size-icon-sm [&_svg]:shrink-0">
              {todo.length ? (
                todo.map(({ icon, text }) => (
                  <li key={text} className="flex gap-space-sm">
                    {icon}
                    <span className="min-w-0 wrap-anywhere">{text}</span>
                  </li>
                ))
              ) : (
                <li className="flex gap-space-sm text-success-fg">
                  <CircleCheck />
                  {t('agents.templatesPage.preview.ready')}
                </li>
              )}
            </ul>
          </section>
          <Input
            {...field}
            ref={nameField}
            id="template-name"
            helpText={t('agents.templatesPage.createDescription')}
          />
        </div>
      </div>
    </CreateDialog>
  )
}

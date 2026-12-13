/**
 * Adapted from shadcn/ui's Base Model Selector (MIT).
 * https://ui.shadcn.com/docs/ai-elements/base/model-selector
 * The inline button and grouped, checked choices use the same selection as
 * search. Only explicit activation changes the model used for the next turn.
 */
import {
  BadgeCheck,
  ChevronDown,
  CircleHelp,
  LockKeyhole,
  TriangleAlert,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { ModelCapability } from './model-capabilities'
import {
  ModelContextWindow,
  type ModelOption,
  type modelOptions,
} from './model-select-options'

export interface ModelTask {
  tools: boolean
  vision: boolean
}

// A chat-only registration doesn't prove the provider cannot process images.
// is_tools, in contrast, is an explicit switch on the tenant registration.
function modelFit(task: ModelTask, info: ModelOption['capabilities']) {
  if (task.tools && info?.tools === false) return 'toolsOff'
  const toolsUnknown = task.tools && info?.tools !== true
  if (task.vision && !info?.vision)
    return toolsUnknown ? 'bothUnknown' : 'visionUnknown'
  if (toolsUnknown) return 'toolsUnknown'
  if (task.vision) return task.tools ? 'both' : 'vision'
  return 'tools'
}

const order = [
  'both',
  'vision',
  'tools',
  'visionUnknown',
  'toolsUnknown',
  'bothUnknown',
  'toolsOff',
] as const
type Fit = ReturnType<typeof modelFit>

function confirmed(fit: Fit) {
  return fit === 'both' || fit === 'vision' || fit === 'tools'
}

function FitLabel({
  fit,
  compact,
}: {
  fit: Fit | 'locked'
  compact?: boolean
}) {
  const { t } = useTranslation()
  const matched = fit !== 'locked' && confirmed(fit)
  const Icon =
    fit === 'locked'
      ? LockKeyhole
      : matched
        ? BadgeCheck
        : fit === 'toolsOff'
          ? TriangleAlert
          : CircleHelp
  const text = t(`common.modelPicker.task.${fit}`)
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-space-xs text-xs font-medium',
        compact && matched && 'max-[360px]:sr-only',
        matched
          ? 'text-accent-fg'
          : fit === 'toolsOff'
            ? 'text-warning-fg'
            : 'text-fg-muted',
      )}
      title={compact ? text : undefined}
    >
      <Icon className="size-icon-sm" aria-hidden />
      <span
        className={
          compact ? (matched ? 'sr-only' : 'sr-only sm:not-sr-only') : undefined
        }
      >
        {text}
      </span>
    </span>
  )
}

/** In a task group, a model still needs an identifiable and searchable provider. */
function TaskDetails({
  info,
}: {
  info: NonNullable<ModelOption['capabilities']>
}) {
  return (
    <span className="flex flex-wrap items-center gap-x-space-sm gap-y-space-2xs">
      <span className="max-w-full truncate">{info.provider}</span>
      {info.vision && <ModelCapability type="image2text" />}
      {info.tools && <ModelCapability type="tools" />}
      <ModelContextWindow tokens={info.tokens} />
    </span>
  )
}

export function taskModelGroups(
  groups: ReturnType<typeof modelOptions>['options'],
  task?: ModelTask,
) {
  if (!task?.tools && !task?.vision) return groups
  // The provider groups have already de-duplicated models registered for
  // multiple types and removed disabled rows. Never re-add a disabled model.
  const buckets = new Map<Fit, ModelOption[]>()
  for (const group of groups) {
    for (const option of group.options) {
      const info = option.capabilities
      const fit = modelFit(task, info)
      const rows = buckets.get(fit) ?? []
      rows.push({
        ...option,
        description: info ? <TaskDetails info={info} /> : option.description,
      })
      buckets.set(fit, rows)
    }
  }
  return order.flatMap((fit) => {
    const options = buckets.get(fit)
    return options ? [{ label: <FitLabel fit={fit} />, options }] : []
  })
}

export function ModelTaskIndicator({
  id,
  selected,
  locked,
  task,
}: {
  id: string
  selected?: ModelOption
  locked?: boolean
  task?: ModelTask
}) {
  const fit = locked
    ? 'locked'
    : selected && !selected.disabled && (task?.tools || task?.vision)
      ? modelFit(task, selected.capabilities)
      : undefined
  return (
    <span id={id} className="inline-flex shrink-0 items-center gap-space-xs">
      {fit && <FitLabel fit={fit} compact />}
      {!locked && (
        <ChevronDown className="size-icon-sm text-fg-subtle" aria-hidden />
      )}
    </span>
  )
}

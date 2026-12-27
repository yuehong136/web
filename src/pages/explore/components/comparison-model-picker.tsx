import { ChatModelSelector } from '@/components/chat/ChatModelSelector'
import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Slider } from '@/components/ui/slider'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Spinner } from '@/components/ui/spinner'
import { getLLMModelValue, type MyLLMProvider } from '@/stores/model'
import { useTranslation } from 'react-i18next'
import { useMemo, type ReactNode } from 'react'
import {
  Check,
  CircleAlert,
  CircleStop,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import type { RunPhase } from '@/lib/streaming'
import type { ModelComparison } from '@/pages/explore/hooks/use-model-comparison'
import type { ComparisonColumn } from '@/pages/explore/hooks/model-comparison'

export function ComparisonStatus({
  phase,
  compact = false,
}: {
  phase?: RunPhase
  compact?: boolean
}) {
  const { t } = useTranslation()
  if (!phase) return null
  const [icon, label] =
    phase === 'running' || phase === 'cancelRequested'
      ? [<Spinner key="progress" size="sm" />, t('explore.comparison.running')]
      : phase === 'completed'
        ? [
            <Check
              key="complete"
              aria-hidden
              className="size-icon-sm text-success-fg"
            />,
            t('explore.comparison.done'),
          ]
        : phase === 'failed' || phase === 'interrupted'
          ? [
              <CircleAlert
                key="error"
                aria-hidden
                className="size-icon-sm text-danger-fg"
              />,
              t('explore.comparison.failed'),
            ]
          : [
              <CircleStop key="stopped" aria-hidden className="size-icon-sm" />,
              t('explore.comparison.stopped'),
            ]
  return (
    <span
      className="inline-flex shrink-0 items-center gap-space-xs text-xs text-fg-subtle"
      title={label}
    >
      {icon}
      <span className={compact ? 'sr-only' : undefined}>{label}</span>
    </span>
  )
}

interface PickerProps {
  comparison: ModelComparison
  providers: MyLLMProvider
  index: number
  defaultTemperature?: number
  compact?: boolean
}

function Parameters({
  column,
  defaultTemperature,
  comparison,
  index,
  selector,
}: Omit<PickerProps, 'providers'> & {
  column: ComparisonColumn
  selector?: ReactNode
}) {
  const { t } = useTranslation()
  const { temperature, thinking } = column
  const changed = temperature !== undefined || thinking !== undefined
  const title = t('explore.comparison.settings', { model: column.model.label })
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          className="relative"
          aria-label={title}
          title={title}
        >
          <SlidersHorizontal aria-hidden />
          {changed && (
            <span
              aria-hidden
              className="absolute top-space-2xs right-space-2xs size-1.5 rounded-full bg-accent-fg ring-2 ring-surface"
            />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        aria-label={title}
        className="max-h-[var(--radix-popover-content-available-height)] w-72 max-w-[calc(100vw-1rem)] space-y-space-lg overflow-y-auto p-space-base text-sm text-fg"
      >
        <div className="flex items-center gap-space-xs">
          {selector ?? (
            <h3 className="min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]">
              {column.model.label}
            </h3>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={!changed}
            onClick={() =>
              comparison.configure(index, {
                temperature: undefined,
                thinking: undefined,
              })
            }
          >
            {t('explore.comparison.reset')}
          </Button>
        </div>
        {selector && comparison.statuses[index] && (
          <p className="text-xs text-fg-muted">
            {t('explore.comparison.switchHint')}
          </p>
        )}
        <div className="space-y-space-sm">
          <div className="flex items-center justify-between">
            <span>{t('explore.comparison.temperature')}</span>
            <output className="text-fg-muted tabular-nums">
              {temperature ??
                defaultTemperature ??
                t('explore.comparison.inherit')}
            </output>
          </div>
          <Slider
            aria-label={t('explore.comparison.temperature')}
            value={[temperature ?? defaultTemperature ?? 1]}
            min={0}
            max={2}
            step={0.1}
            onValueChange={([next]) =>
              comparison.configure(index, { temperature: next })
            }
          />
        </div>
        <div className="space-y-space-sm">
          <p>{t('explore.comparison.thinking')}</p>
          <SegmentedControl
            fullWidth
            size="sm"
            aria-label={t('explore.comparison.thinking')}
            value={thinking === undefined ? 'default' : thinking ? 'on' : 'off'}
            onValueChange={(next) =>
              comparison.configure(index, {
                thinking: next === 'default' ? undefined : next === 'on',
              })
            }
            options={[
              { value: 'default', label: t('explore.comparison.inherit') },
              { value: 'on', label: t('explore.comparison.on') },
              { value: 'off', label: t('explore.comparison.off') },
            ]}
          />
          <p className="text-xs text-fg-subtle">
            {t('explore.comparison.thinkingHelp')}
          </p>
        </div>
        <p className="border-t border-line-subtle pt-space-sm text-xs leading-relaxed text-fg-muted">
          {t('explore.comparison.nextOnly')}
        </p>
      </PopoverContent>
    </Popover>
  )
}

export function ComparisonModelPicker({
  comparison,
  providers,
  index,
  defaultTemperature,
  compact,
}: PickerProps) {
  const { t } = useTranslation()
  const { columns, statuses, available, usable } = comparison
  const column = columns[index]
  const choices = useMemo(() => {
    const others = new Set(
      columns.filter((_, n) => n !== index).map((col) => col.model.reference),
    )
    return Object.fromEntries(
      Object.entries(providers).map(([name, group]) => [
        name,
        {
          ...group,
          llm: group.llm.filter(
            (item) => !others.has(getLLMModelValue(item, name)),
          ),
        },
      ]),
    )
  }, [providers, columns, index])
  const selector = (
    <div
      className="min-w-0 flex-1"
      title={
        statuses[index]
          ? t('explore.comparison.switchHint')
          : column.model.label
      }
    >
      <ChatModelSelector
        models={choices}
        variant="minimal"
        valueMode="nameWithProvider"
        dropdownDirection="down"
        selectedModelName={column.model.reference}
        disabled={comparison.running}
        onSelect={(reference) => {
          const next = available.find((item) => item.reference === reference)
          if (next) comparison.choose(index, next)
        }}
        triggerClassName={
          compact
            ? 'h-auto max-w-full py-space-xs font-semibold text-fg [&_span.truncate]:whitespace-normal [&_span.truncate]:[overflow-wrap:anywhere]'
            : 'max-w-full font-semibold text-fg'
        }
      />
    </div>
  )
  const remove = comparison.canRemove && (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={[t('explore.comparison.remove'), column.model.label].join(
        ' · ',
      )}
      disabled={comparison.running}
      onClick={() => comparison.requestRemoval(index)}
    >
      <X aria-hidden />
    </Button>
  )
  if (compact)
    return (
      <>
        <Parameters
          {...{ comparison, index, column, defaultTemperature, selector }}
        />
        {remove}
      </>
    )
  return (
    <fieldset
      aria-label={column.model.label}
      className="flex min-w-0 items-center gap-space-xs"
    >
      {selector}
      <output aria-atomic className="inline-flex">
        <ComparisonStatus phase={statuses[index]} />
      </output>
      <Parameters {...{ comparison, index, column, defaultTemperature }} />
      {remove}
      {!usable[index] && (
        <CircleAlert
          className="size-icon-sm text-warning-fg"
          aria-label={t('explore.comparison.unavailable')}
        />
      )}
    </fieldset>
  )
}

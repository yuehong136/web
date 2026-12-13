import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { Settings } from 'lucide-react'
import { FormTooltip } from '@/components/ui/tooltip'
import { ModelSelect } from '@/components/models/model-select'
import { modelOptions } from '@/components/models/model-select-options'
import {
  ModelTaskIndicator,
  taskModelGroups,
  type ModelTask,
} from '@/components/models/model-task-options'
import type { MyLLMProvider } from '@/stores/model'
import { cn } from '@/lib/utils'

type ChatModelSelectorVariant = 'default' | 'compact' | 'minimal'
interface ChatModelSelectorProps {
  models: MyLLMProvider
  selectedModelName: string | null
  onSelect: (modelName: string | null) => void
  loading?: boolean
  error?: string
  onRetry?: () => unknown
  modelTypes?: ('chat' | 'image2text')[]
  valueMode?: 'name' | 'nameWithProvider'
  variant?: ChatModelSelectorVariant
  /** @deprecated Use variant="compact". */
  compact?: boolean
  disabled?: boolean
  task?: ModelTask
  lockedByApp?: boolean
  triggerClassName?: string
  dropdownDirection?: 'up' | 'down'
}
export function ChatModelSelector({
  models,
  selectedModelName,
  onSelect,
  loading = false,
  error,
  onRetry,
  modelTypes = ['chat', 'image2text'],
  valueMode = 'name',
  variant,
  compact = false,
  disabled = false,
  task,
  lockedByApp = false,
  triggerClassName,
  dropdownDirection = 'up',
}: ChatModelSelectorProps) {
  const { t } = useTranslation()
  const indicatorId = useId()
  const navigate = useNavigate()
  const actualVariant = variant ?? (compact ? 'compact' : 'default')
  const choices = modelOptions(models ?? {}, modelTypes, valueMode)
  const inline = Boolean(task || lockedByApp)
  const activeTask = lockedByApp || loading || error ? undefined : task
  return (
    <div
      className={cn(
        'min-w-0 space-y-2',
        actualVariant !== 'default' && 'max-w-full',
        inline && 'sm:max-w-[20rem]',
      )}
    >
      {actualVariant === 'default' && (
        <div className="flex items-center gap-1 text-xs font-medium text-fg">
          {t('chat.modelSelector.label')}
          <FormTooltip tooltip={t('chat.modelSelector.tooltip')} />
        </div>
      )}
      {!lockedByApp &&
      !selectedModelName &&
      !loading &&
      !error &&
      !choices.options.length ? (
        <button
          type="button"
          disabled={disabled}
          onClick={() => navigate('/settings/model-providers')}
          title={t('chat.modelSelector.configureAction')}
          className="flex h-10 items-center gap-2 rounded-radius-md px-3 text-sm text-warning-fg hover:bg-warning-soft"
        >
          <Settings aria-hidden className="size-4" />
          {t('chat.modelSelector.configure')}
        </button>
      ) : (
        <ModelSelect
          knownOptions={choices.knownOptions}
          options={taskModelGroups(choices.options, activeTask)}
          value={selectedModelName ?? ''}
          onChange={(next) => onSelect(next || null)}
          loading={loading}
          error={error}
          onRetry={onRetry}
          variant={actualVariant}
          side={
            actualVariant === 'default' || dropdownDirection === 'down'
              ? 'bottom'
              : 'top'
          }
          disabled={disabled || lockedByApp}
          inputGroup={inline}
          aria-describedby={inline ? indicatorId : undefined}
          renderIndicator={
            inline
              ? (selected) => (
                  <ModelTaskIndicator
                    id={indicatorId}
                    selected={selected}
                    locked={lockedByApp}
                    task={activeTask}
                  />
                )
              : undefined
          }
          ariaLabel={t('chat.modelSelector.label')}
          placeholder={t(
            lockedByApp
              ? 'common.modelPicker.task.appDefault'
              : 'chat.modelSelector.placeholder',
          )}
          emptyText={t('chat.modelSelector.noMatch')}
          triggerClassName={cn(
            inline &&
              'gap-space-xs rounded-radius-full bg-transparent px-space-sm max-sm:px-space-xs',
            activeTask?.tools && 'max-[360px]:[&>span[aria-hidden]]:hidden',
            lockedByApp && 'disabled:opacity-100',
            triggerClassName,
          )}
        />
      )}
    </div>
  )
}

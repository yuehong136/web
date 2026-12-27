/**
 * 顶部 "生成" 弹出面板按钮
 *
 * - 运行中：图标脉冲动画
 * - 有已完成结果：按钮右上角绿色小圆点
 * - 下拉面板中展示所有任务状态详情
 */

import React, { memo, useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { WandSparkles } from 'lucide-react'
import { Button } from '@/components/ui'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { GenerateTaskStatus, GenerateTaskType } from '@/hooks/use-generate-task'
import { GenerateTasks, type GenerateTasksProps } from './generate-tasks'

const GenerateButtonComponent: React.FC<GenerateTasksProps> = (tasks) => {
  const { disabled = false, graphStatus, raptorStatus, onDelete } = tasks
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const handleDelete = useCallback(
    (type: GenerateTaskType) => {
      setOpen(false)
      onDelete(type)
    },
    [onDelete],
  )
  const hasRunning =
    graphStatus === GenerateTaskStatus.Running ||
    raptorStatus === GenerateTaskStatus.Running

  const hasCompleted =
    graphStatus === GenerateTaskStatus.Completed ||
    raptorStatus === GenerateTaskStatus.Completed

  const hasFailed =
    graphStatus === GenerateTaskStatus.Failed ||
    raptorStatus === GenerateTaskStatus.Failed

  const dotClass = useMemo(() => {
    if (hasRunning) return 'bg-line-focus animate-pulse'
    if (hasFailed) return 'bg-danger-fg'
    if (hasCompleted) return 'bg-success-fg'
    return null
  }, [hasRunning, hasFailed, hasCompleted])

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip
        content={
          disabled
            ? t('knowledge.documents.generate.disabledTooltip')
            : t('knowledge.documents.generate.tooltip')
        }
      >
        <PopoverTrigger asChild>
          <Button
            type="button"
            className="relative"
            variant="outline"
            disabled={disabled}
          >
            <WandSparkles
              className={cn('size-icon-sm', hasRunning && 'animate-pulse')}
              aria-hidden="true"
            />
            {t('knowledge.documents.generate.button')}
            {/* 状态指示圆点 */}
            {dotClass && !disabled && (
              <span
                aria-hidden="true"
                className={cn(
                  'absolute -top-1 -right-1 size-2.5 rounded-radius-full border-2 border-surface',
                  dotClass,
                )}
              />
            )}
          </Button>
        </PopoverTrigger>
      </Tooltip>
      {/* Task controls, not menu items: a popover keeps them in the Tab order. */}
      <PopoverContent
        aria-label={t('knowledge.documents.generate.button')}
        align="end"
        sideOffset={8}
        className="w-[360px]"
      >
        <GenerateTasks {...tasks} onDelete={handleDelete} />
      </PopoverContent>
    </Popover>
  )
}

export const GenerateButton = memo(GenerateButtonComponent)

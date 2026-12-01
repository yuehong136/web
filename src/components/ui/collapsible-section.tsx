/**
 * 可折叠区域组件
 * 用于表单的高级设置等需要折叠/展开的场景
 */

import type { FC, ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { cn } from '@/lib/utils'

interface CollapsibleSectionProps {
  /** 区域标题 */
  title: string
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** 是否默认展开 */
  defaultOpen?: boolean
  /** 子内容 */
  children: ReactNode
  /** 自定义类名 */
  className?: string
  contentClassName?: string
  /** 标题前的图标 */
  icon?: ReactNode
  /** 标题右侧的额外内容 */
  extra?: ReactNode
}

export const CollapsibleSection: FC<CollapsibleSectionProps> = ({
  title,
  open,
  onOpenChange,
  defaultOpen = false,
  children,
  className,
  contentClassName,
  icon,
  extra,
}) => (
  <Collapsible
    open={open}
    defaultOpen={defaultOpen}
    onOpenChange={onOpenChange}
    className={cn('w-full', className)}
  >
    <div className="flex w-full items-center gap-1.5">
      <CollapsibleTrigger className="group flex flex-1 cursor-pointer items-center gap-1.5 rounded-radius-sm text-fg-muted transition-colors hover:text-fg focus-visible:outline-2 focus-visible:outline-line-focus data-[state=open]:text-accent-fg">
        <ChevronRight
          aria-hidden
          className="size-icon-sm transition-transform group-data-[state=open]:rotate-90"
        />
        {icon && <span>{icon}</span>}
        <span className="text-base font-medium">{title}</span>
      </CollapsibleTrigger>
      {extra && <div className="ml-auto">{extra}</div>}
    </div>
    <CollapsibleContent className="overflow-hidden data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down">
      <div className={cn('pt-4', contentClassName)}>{children}</div>
    </CollapsibleContent>
  </Collapsible>
)

CollapsibleSection.displayName = 'CollapsibleSection'

import type { ReactNode } from 'react'
import { Tooltip as Primitive } from '@base-ui/react/tooltip'

export function TooltipProvider({
  children,
  delayDuration = 200,
}: {
  children: ReactNode
  delayDuration?: number
}) {
  return (
    <Primitive.Provider delay={delayDuration}>{children}</Primitive.Provider>
  )
}

export const AppTooltipProvider = TooltipProvider

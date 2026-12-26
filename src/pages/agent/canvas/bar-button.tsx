import { ControlButton } from '@xyflow/react'
import type { LucideIcon } from 'lucide-react'
import type { ComponentProps } from 'react'
import { Tooltip } from '@/components/ui/tooltip'

/** A button of the canvas controls. It stays focusable while it has nothing to
 * do: the last undo, or the last step closer, must not drop the focus. */
export function BarButton({
  icon: Icon,
  label,
  keys,
  disabled = false,
  onClick,
  ...props
}: Omit<ComponentProps<typeof ControlButton>, 'onClick'> & {
  icon: LucideIcon
  label: string
  keys?: string[]
  onClick: () => void
}) {
  return (
    <Tooltip content={label} shortcut={keys} asChild>
      <ControlButton
        {...props}
        aria-label={label}
        aria-disabled={disabled}
        onClick={() => {
          if (!disabled) onClick()
        }}
      >
        <Icon aria-hidden className="fill-none" />
      </ControlButton>
    </Tooltip>
  )
}

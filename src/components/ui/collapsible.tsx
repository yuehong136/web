import { Collapsible as Disclosure } from '@base-ui/react/collapsible'
import { cn } from '@/lib/utils'
import { disclosurePanelClass } from './disclosure-motion'

export function Collapsible({
  onOpenChange,
  ...props
}: Omit<Disclosure.Root.Props, 'onOpenChange'> & {
  onOpenChange?: (open: boolean) => void
}) {
  return (
    <Disclosure.Root
      data-slot="collapsible"
      {...props}
      onOpenChange={(open) => onOpenChange?.(open)}
    />
  )
}

export function CollapsibleTrigger(props: Disclosure.Trigger.Props) {
  return <Disclosure.Trigger data-slot="collapsible-trigger" {...props} />
}

/** `className` styles the content, inside the panel that animates. */
export function CollapsibleContent({
  className,
  children,
  ...props
}: Omit<Disclosure.Panel.Props, 'className' | 'render'> & {
  className?: string
}) {
  return (
    <Disclosure.Panel
      data-slot="collapsible-content"
      className={cn(disclosurePanelClass, 'h-(--collapsible-panel-height)')}
      {...props}
    >
      <div className={className}>{children}</div>
    </Disclosure.Panel>
  )
}

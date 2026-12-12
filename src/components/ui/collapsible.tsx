import { Collapsible as Disclosure } from '@base-ui/react/collapsible'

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

export function CollapsibleContent(props: Disclosure.Panel.Props) {
  return <Disclosure.Panel data-slot="collapsible-content" {...props} />
}

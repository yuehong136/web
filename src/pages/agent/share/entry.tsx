import { Button, type ButtonProps } from '@/components/ui/button'
import { onDemandPanel } from '../components/on-demand-panel'

/** The dialog, its settings and its preview: code that no graph needs. */
export const ShareEntry = onDemandPanel(async () => ({
  default: (await import('./share-panel')).SharePanel,
}))

const preload = () => void ShareEntry.preload()

export function ShareTrigger({
  onOpen,
  ...props
}: ButtonProps & { onOpen: () => void }) {
  return (
    <Button
      {...props}
      type="button"
      aria-haspopup="dialog"
      onFocus={preload}
      onPointerEnter={preload}
      onClick={(event) => {
        // WebKit does not focus a button activated by touch or pointer.
        event.currentTarget.focus({ preventScroll: true })
        onOpen()
      }}
    />
  )
}

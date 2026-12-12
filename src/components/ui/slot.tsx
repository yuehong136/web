import { forwardRef, isValidElement, type HTMLAttributes } from 'react'
import { useRender } from '@base-ui/react/use-render'

/** Bridge for components that still accept a single asChild element.
 * Base UI merges the child's ref, handlers, classes and style with our own.
 */
export const Slot = forwardRef<HTMLElement, HTMLAttributes<HTMLElement>>(
  function Slot({ children, ...props }, ref) {
    const element = isValidElement(children) ? children : undefined
    return useRender({
      render: element,
      enabled: Boolean(element),
      props,
      ref,
    })
  },
)

/**
 * Adapted from shadcn/ui base-nova (MIT), Copyright (c) 2023 shadcn.
 * https://ui.shadcn.com/r/styles/base-nova/input-group.json
 * Prompt input uses block addons and delegates its surface and focus styles
 * to the composer. Only a click on empty space can move focus to the draft.
 */
import type * as React from 'react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'

function InputGroup({
  className,
  onClickCapture,
  ...props
}: React.ComponentProps<'fieldset'>) {
  return (
    <fieldset
      data-slot="input-group"
      onClickCapture={(e) => {
        onClickCapture?.(e)
        if (
          e.defaultPrevented ||
          !(e.target instanceof HTMLElement) ||
          e.target.dataset.slot !== 'input-group-addon'
        )
          return
        e.currentTarget
          .querySelector<HTMLTextAreaElement>(':scope > textarea')
          ?.focus({ preventScroll: true })
      }}
      className={cn(
        'group/input-group relative flex w-full min-w-0 flex-col',
        className,
      )}
      {...props}
    />
  )
}

function InputGroupAddon({
  className,
  align,
  ...props
}: React.ComponentProps<'div'> & { align: 'block-start' | 'block-end' }) {
  return (
    <div
      data-slot="input-group-addon"
      data-align={align}
      className={cn('flex w-full min-w-0', className)}
      {...props}
    />
  )
}

/** The sm variant used by shadcn's base/model-selector-demo. */
function InputGroupButton({
  className,
  type = 'button',
  variant = 'ghost',
  ...props
}: Omit<React.ComponentProps<typeof Button>, 'size'>) {
  return (
    <Button
      type={type}
      data-size="sm"
      size="sm"
      variant={variant}
      className={cn('flex items-center gap-2 text-sm shadow-none', className)}
      {...props}
    />
  )
}

function InputGroupTextarea({
  className,
  ...props
}: React.ComponentProps<'textarea'>) {
  return (
    <Textarea
      variant="chat"
      data-slot="input-group-control"
      className={cn(
        'resize-none rounded-none border-0 bg-transparent shadow-none',
        className,
      )}
      {...props}
    />
  )
}

export { InputGroup, InputGroupAddon, InputGroupButton, InputGroupTextarea }

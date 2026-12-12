/**
 * Message parts, adapted from Vercel AI Elements `message.tsx`
 * (https://github.com/vercel/ai-elements), Copyright 2023 Vercel, Inc.,
 * licensed under the Apache License, Version 2.0
 * (http://www.apache.org/licenses/LICENSE-2.0).
 *
 * Modified for this app. The shadcn/ui Message primitives own layout.
 * The thread supplies XMarkdown and run parts, and keeps the AI Elements
 * action API. User bubbles use the theme tokens in app-chat-message.css.
 */
import type {
  ButtonHTMLAttributes,
  HTMLAttributes,
  ReactNode,
  Ref,
} from 'react'
import { Button } from '@/components/ui/button'
import {
  Message as MessageRoot,
  MessageAvatar,
  MessageContent as MessageBody,
  MessageFooter,
} from '@/components/ui/message'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import '@/components/chat/app-chat-message.css'

export type MessageRole = 'user' | 'assistant'

export type MessageProps = HTMLAttributes<HTMLElement> & {
  from: MessageRole
  /** Shown beside the message (e.g. the app in Studio's test chat). */
  avatar?: ReactNode
}

/** One message: answers start-aligned, user turns end-aligned. */
export function Message({
  from,
  avatar,
  className,
  children,
  ...props
}: MessageProps) {
  return (
    <MessageRoot
      align={from === 'user' ? 'end' : 'start'}
      data-from={from}
      data-has-avatar={avatar ? true : undefined}
      className={cn(
        'chat-transcript-message',
        !avatar && 'flex-col gap-space-xs',
        className,
      )}
      {...props}
    >
      {avatar ? (
        <>
          <MessageAvatar className="chat-message-avatar">
            {avatar}
          </MessageAvatar>
          <div className="chat-message-column flex min-w-0 flex-1 flex-col gap-space-xs">
            {children}
          </div>
        </>
      ) : (
        children
      )}
    </MessageRoot>
  )
}

/** The message text: a compact bubble for the user, plain for answers. */
export function MessageContent({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <MessageBody
      className={cn('chat-message-body gap-0', className)}
      {...props}
    />
  )
}

export type MessageActionsProps = HTMLAttributes<HTMLDivElement> & {
  /**
   * Keep the actions visible. Only the latest answer does; earlier messages
   * reveal theirs on hover or keyboard focus (always on touch screens).
   */
  persistent?: boolean
}

export function MessageActions({
  persistent = false,
  className,
  ...props
}: MessageActionsProps) {
  return (
    <MessageFooter
      className={cn(
        'chat-message-actions gap-space-2xs self-start px-0 text-fg-subtle',
        className,
      )}
      data-persistent={persistent || undefined}
      {...props}
    />
  )
}

export type MessageActionProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** The accessible name, also shown as a tooltip. */
  label: string
  ref?: Ref<HTMLButtonElement>
}

/** An icon button in a message's actions, named for assistive tech. */
export function MessageAction({
  label,
  children,
  ...props
}: MessageActionProps) {
  return (
    <Tooltip content={label} asChild>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={label}
        {...props}
      >
        {children}
      </Button>
    </Tooltip>
  )
}

/** A line of meta after the actions, e.g. model and time. */
export function MessageToolbar({
  className,
  ...props
}: HTMLAttributes<HTMLSpanElement>) {
  return <span className={cn('chat-message-meta', className)} {...props} />
}

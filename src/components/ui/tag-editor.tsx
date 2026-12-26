import { useTranslation } from 'react-i18next'
import React, { useState, useRef, useEffect } from 'react'
import type { ClipboardEvent, KeyboardEvent } from 'react'
import { X, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Input } from './input'
import { Button } from './button'
import { Tooltip } from './tooltip'

interface TagEditorProps {
  value?: string[]
  onChange?: (tags: string[]) => void
  disabled?: boolean
  placeholder?: string
  className?: string
  tagClassName?: string
  maxTags?: number
  /** A pasted list is split at commas too. Not where a tag is a sentence. */
  splitCommas?: boolean
  variant?: 'default' | 'info' | 'success' | 'warning'
}

const variantStyles = {
  default: {
    bg: 'var(--color-sunken)',
    text: 'var(--color-fg)',
    border: 'var(--color-line)',
  },
  info: {
    bg: 'var(--color-info-soft)',
    text: 'var(--color-info-fg)',
    border: 'var(--color-info-soft)',
  },
  success: {
    bg: 'var(--color-success-soft)',
    text: 'var(--color-success-fg)',
    border: 'var(--color-success-soft)',
  },
  warning: {
    bg: 'var(--color-warning-soft)',
    text: 'var(--color-warning-fg)',
    border: 'var(--color-warning-soft)',
  },
}

const splitTags = (text: string, separator: RegExp) =>
  text
    .split(separator)
    .map((tag) => tag.trim())
    .filter(Boolean)

const TagEditor = React.forwardRef<HTMLDivElement, TagEditorProps>(
  (
    {
      value = [],
      onChange,
      disabled = false,
      placeholder,
      className,
      tagClassName,
      maxTags,
      splitCommas = true,
      variant = 'default',
    },
    ref,
  ) => {
    const { t } = useTranslation()
    const [inputVisible, setInputVisible] = useState(false)
    const [inputValue, setInputValue] = useState('')
    /** Backspace in the empty input marks the last tag, the next one removes it. */
    const [marked, setMarked] = useState(false)
    const inputRef = useRef<HTMLInputElement>(null)
    const addRef = useRef<HTMLButtonElement>(null)
    /** A key took the input away, so the keyboard goes on at the add button. */
    const closedByKey = useRef(false)
    const styles = variantStyles[variant]

    useEffect(() => {
      if (inputVisible) inputRef.current?.focus()
      else if (closedByKey.current) addRef.current?.focus()
      closedByKey.current = false
    }, [inputVisible])

    const handleClose = (removedTag: string) => {
      if (disabled) return
      const newTags = value.filter((tag) => tag !== removedTag)
      onChange?.(newTags)
    }

    const showInput = () => {
      if (disabled) return
      if (maxTags && value.length >= maxTags) return
      setInputVisible(true)
    }

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      setInputValue(e.target.value)
      setMarked(false)
    }

    /** Adds each of them once. */
    const addTags = (tags: string[]) => {
      const newTags = [...new Set(tags)].filter((tag) => !value.includes(tag))
      if (maxTags) newTags.splice(maxTags - value.length)
      if (newTags.length > 0) onChange?.([...value, ...newTags])
    }

    const handleInputConfirm = () => {
      if (disabled) return
      // 支持分号分隔多个标签
      addTags(splitTags(inputValue, /[;；]/))
      setInputVisible(false)
      setInputValue('')
      setMarked(false)
    }

    const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
      const { selectionStart, selectionEnd } = e.currentTarget
      const text =
        inputValue.slice(0, selectionStart ?? undefined) +
        e.clipboardData.getData('text') +
        inputValue.slice(selectionEnd ?? inputValue.length)
      const tags = splitTags(text, splitCommas ? /[,，、;；\r\n]/ : /[;；\r\n]/)
      setMarked(false)
      // A single tag is pasted as text, to go on with.
      if (tags.length < 2) return
      e.preventDefault()
      addTags(tags)
      setInputValue('')
    }

    const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
      // The keys belong to the input method while it is composing.
      if (e.nativeEvent.isComposing || e.keyCode === 229) return
      if (e.key === 'Backspace' && !inputValue && value.length > 0) {
        // Held down to clear the input, it stops at the tags.
        if (e.repeat) return
        if (marked) onChange?.(value.slice(0, -1))
        setMarked(!marked)
        return
      }
      setMarked(false)
      if (e.key === 'Enter') {
        e.preventDefault()
        closedByKey.current = true
        handleInputConfirm()
      } else if (e.key === 'Escape') {
        // Drops this input only, not the dialog around it.
        e.stopPropagation()
        closedByKey.current = true
        setInputVisible(false)
        setInputValue('')
      }
    }

    const canAddMore = !maxTags || value.length < maxTags

    return (
      // Positioned, so the hidden text below cannot lengthen what scrolls.
      <div ref={ref} className={cn('relative flex flex-wrap gap-2', className)}>
        {value.map((tag, index) => (
          <Tooltip key={`${tag}-${index}`} content={tag}>
            <div
              className={cn(
                'inline-flex items-center gap-space-xs rounded-radius-sm border border-dashed px-space-sm py-space-2xs text-xs leading-4 font-medium transition-colors',
                marked &&
                  index === value.length - 1 &&
                  'outline-2 outline-offset-1 outline-line-focus',
                tagClassName,
              )}
              style={{
                backgroundColor: styles.bg,
                color: styles.text,
                borderColor: styles.border,
              }}
            >
              <span className="max-w-32 truncate">{tag}</span>
              {!disabled && (
                <button
                  type="button"
                  aria-label={t('common.remove')}
                  title={tag}
                  className="rounded-radius-sm opacity-60 transition-opacity hover:opacity-100 focus-visible:outline-2 focus-visible:outline-line-focus"
                  onClick={(e) => {
                    e.stopPropagation()
                    handleClose(tag)
                  }}
                >
                  <X className="size-icon-sm" />
                </button>
              )}
            </div>
          </Tooltip>
        ))}

        {inputVisible ? (
          <Input
            ref={inputRef}
            type="text"
            value={inputValue}
            onChange={handleInputChange}
            onBlur={handleInputConfirm}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            placeholder={placeholder ?? t('common.tagEditor.placeholder')}
            className="h-7 w-32 text-xs"
            disabled={disabled}
          />
        ) : (
          canAddMore &&
          !disabled && (
            <Button
              ref={addRef}
              type="button"
              variant="ghost"
              size="sm"
              onClick={showInput}
              className="h-7 border border-dashed px-2"
              style={{
                borderColor: 'var(--color-line)',
                color: 'var(--color-fg-muted)',
              }}
            >
              <Plus className="mr-1 h-3 w-3" />
              <span className="text-xs">{t('common.add')}</span>
            </Button>
          )
        )}
        <output className="sr-only">
          {marked && value.length > 0
            ? t('common.tagEditor.marked', { tag: value.at(-1) })
            : null}
        </output>
      </div>
    )
  },
)

TagEditor.displayName = 'TagEditor'

export { TagEditor }
export type { TagEditorProps }

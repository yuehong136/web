import type { InitialConfigType } from '@lexical/react/LexicalComposer'
import { LexicalComposer } from '@lexical/react/LexicalComposer'
import { ContentEditable } from '@lexical/react/LexicalContentEditable'
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary'
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin'
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin'
import { HeadingNode, QuoteNode } from '@lexical/rich-text'
import type { EditorState, Klass, LexicalEditor, LexicalNode } from 'lexical'
import {
  $getRoot,
  $getSelection,
  $isDecoratorNode,
  $isElementNode,
} from 'lexical'

import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { useBuildPromptVariableOptions } from '@/pages/agent/hooks/use-get-begin-query'
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext'
import { Variable } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { useCallback, useEffect, useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { REPLACE_PROMPT_COMMAND } from './constant'
import { EnterKeyPlugin } from './enter-key-plugin'
import { PasteHandlerPlugin } from './paste-handler-plugin'
import theme from './theme'
import type { VariableOptionGroup } from './types'
import { extractMissingVariableReferences } from './utils'
import { ValueSyncPlugin } from './value-sync-plugin'
import { PromptAssist } from '@/components/patterns/prompt-assist'
import { VariableNode } from './variable-node'
import { VariableOnChangePlugin } from './variable-on-change-plugin'
import VariablePickerMenuPlugin from './variable-picker-plugin'
import { useExpandedVariableOptions } from '@/pages/agent/hooks/use-build-structured-output'

// Catch any errors that occur during Lexical updates and log them
// or throw them as needed. If you don't throw them, Lexical will
// try to recover gracefully without losing user data.
function onError(error: Error) {
  console.error(error)
}

const Nodes: Array<Klass<LexicalNode>> = [HeadingNode, QuoteNode, VariableNode]

function hasDecoratorDescendant(node: LexicalNode): boolean {
  if ($isDecoratorNode(node)) return true
  if ($isElementNode(node)) {
    return node.getChildren().some(hasDecoratorDescendant)
  }
  return false
}

function useIsEditorEmpty(editor: LexicalEditor) {
  const [isEmpty, setIsEmpty] = useState(true)

  useEffect(() => {
    const compute = () => {
      editor.getEditorState().read(() => {
        const root = $getRoot()
        if (root.getTextContent().trim().length > 0) {
          setIsEmpty(false)
          return
        }
        setIsEmpty(!hasDecoratorDescendant(root))
      })
    }
    compute()
    return editor.registerUpdateListener(compute)
  }, [editor])

  return isEmpty
}

type EditorAccessibilityProps = Pick<
  ComponentProps<typeof ContentEditable>,
  'id' | 'aria-label' | 'aria-describedby' | 'aria-invalid'
>

type PromptContentProps = {
  accessibilityProps?: EditorAccessibilityProps
  showToolbar?: boolean
  multiLine?: boolean
  onBlur?: () => void
  placeholder?: ReactNode
  pathAutoMergeEnabled?: boolean
  onPathAutoMergeChange?: (checked: boolean) => void
  /** Toolbar control after "insert variable", e.g. PromptAssist. */
  toolbarAction?: ReactNode
}

type IProps = {
  value?: string
  onChange?: (value?: string) => void
  onBlur?: () => void
  placeholder?: ReactNode
  options?: VariableOptionGroup[]
  extraOptions?: VariableOptionGroup[]
  nodeId?: string
  enablePathQueryAutoMerge?: boolean
} & Omit<PromptContentProps, 'onBlur' | 'accessibilityProps'> &
  EditorAccessibilityProps

function PromptContent({
  showToolbar = true,
  multiLine = true,
  onBlur,
  placeholder,
  pathAutoMergeEnabled = true,
  onPathAutoMergeChange,
  accessibilityProps,
  toolbarAction,
}: PromptContentProps) {
  const [editor] = useLexicalComposerContext()
  const mergePathId = useId()
  const [isFocused, setIsFocused] = useState(false)
  const isEditorEmpty = useIsEditorEmpty(editor)
  const { t } = useTranslation()

  const insertTextAtCursor = useCallback(() => {
    editor.focus(() => {
      editor.update(() => {
        let selection = $getSelection()

        if (selection === null) {
          $getRoot().selectEnd()
          selection = $getSelection()
        }

        if (selection !== null) {
          selection.insertText(' /')
        }
      })
    })
  }, [editor])

  const handleVariableIconClick = useCallback(() => {
    insertTextAtCursor()
  }, [insertTextAtCursor])

  const handleBlur = useCallback(() => {
    setIsFocused(false)
    onBlur?.()
  }, [onBlur])

  const handleFocus = useCallback(() => {
    setIsFocused(true)
  }, [])

  return (
    <section
      className={cn(
        'overflow-hidden rounded-radius-lg border bg-surface transition-[border-color,box-shadow]',
        isFocused
          ? 'border-accent-line ring-1 ring-accent-line'
          : 'border-line',
      )}
    >
      {showToolbar && (
        <div
          className={cn(
            'flex items-center justify-between gap-space-sm border-b px-space-sm py-space-xs transition-colors',
            isFocused ? 'border-accent-line' : 'border-line',
          )}
        >
          <span className="flex min-w-0 items-center gap-space-xs">
            <Tooltip asChild content={<p>{t('flow.mergePathTip')}</p>}>
              <Switch
                id={mergePathId}
                size="sm"
                checked={pathAutoMergeEnabled}
                onCheckedChange={onPathAutoMergeChange}
                onMouseDown={(e) => e.preventDefault()}
              />
            </Tooltip>
            <Label
              htmlFor={mergePathId}
              className="cursor-pointer truncate text-xs font-normal text-fg-muted"
            >
              {t('flow.mergePath', 'Merge path')}
            </Label>
          </span>
          <span className="flex shrink-0 items-center gap-space-2xs">
            {toolbarAction}
            <Tooltip asChild content={<p>{t('flow.insertVariableTip')}</p>}>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="shrink-0"
                aria-label={t('flow.insertVariable', 'Insert Variable')}
                onMouseDown={(e) => e.preventDefault()}
                onClick={handleVariableIconClick}
              >
                <Variable size={16} />
              </Button>
            </Tooltip>
          </span>
        </div>
      )}
      <div className="relative">
        <ContentEditable
          {...accessibilityProps}
          ariaAutoComplete="list"
          ariaMultiline={multiLine}
          className={cn(
            'prompt-editor-content relative w-full px-space-sm text-base text-fg focus-visible:outline-hidden',
            {
              'max-h-[50vh] min-h-40 overflow-auto py-space-sm': multiLine,
              'min-h-10 overflow-x-auto overflow-y-hidden py-space-sm whitespace-pre':
                !multiLine,
            },
          )}
          onBlur={handleBlur}
          onFocus={handleFocus}
        />
        {isEditorEmpty ? (
          <div
            aria-hidden="true"
            className={cn(
              'pointer-events-none absolute right-space-sm left-space-sm text-base text-fg-muted',
              {
                'top-space-sm': multiLine,
                'top-1/2 -translate-y-1/2 truncate': !multiLine,
              },
            )}
          >
            {placeholder || t('common.promptPlaceholder')}
          </div>
        ) : null}
      </div>
    </section>
  )
}

/** Applies through the editor rather than its value, so that undo works. */
function PromptAssistAction({ value }: { value: string }) {
  const [editor] = useLexicalComposerContext()
  return (
    <PromptAssist
      value={value}
      onApply={(next) => {
        editor.dispatchCommand(REPLACE_PROMPT_COMMAND, next)
        // The dialog hands focus to its button in the next frame. Continue in
        // the prompt from there: the new text can be edited or undone.
        requestAnimationFrame(() => requestAnimationFrame(() => editor.focus()))
      }}
    />
  )
}

export function PromptEditor({
  value,
  onChange,
  onBlur,
  placeholder,
  showToolbar,
  multiLine = true,
  options = [],
  extraOptions = [],
  nodeId,
  enablePathQueryAutoMerge = true,
  id,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
  'aria-invalid': ariaInvalid,
}: IProps) {
  const [pathAutoMergeEnabled, setPathAutoMergeEnabled] = useState(
    enablePathQueryAutoMerge,
  )

  const resetInputs0 = [enablePathQueryAutoMerge]
  const [previousInputs0, setPreviousInputs0] = useState<unknown[] | null>(null)
  if (
    previousInputs0 === null ||
    resetInputs0.some(
      (value, index) => !Object.is(value, previousInputs0[index]),
    )
  ) {
    setPreviousInputs0(resetInputs0)

    setPathAutoMergeEnabled(enablePathQueryAutoMerge)
  }

  const defaultOptions = useBuildPromptVariableOptions(nodeId)
  const baseOptions = useMemo(
    () => (options.length > 0 ? options : defaultOptions),
    [defaultOptions, options],
  )
  const resolvedOptions = useExpandedVariableOptions(
    useMemo(
      () => [...baseOptions, ...extraOptions],
      [baseOptions, extraOptions],
    ),
  )
  const { t } = useTranslation()
  const missingReferencesId = useId()
  const missingReferences = useMemo(
    () => extractMissingVariableReferences(value, resolvedOptions),
    [resolvedOptions, value],
  )
  const initialConfig = useMemo<InitialConfigType>(
    () => ({
      namespace: 'PromptEditor',
      theme,
      onError,
      nodes: Nodes,
    }),
    [],
  )

  const onValueChange = useCallback(
    (editorState: EditorState) => {
      editorState?.read(() => {
        const text = $getRoot().getTextContent()

        onChange?.(text)
      })
    },
    [onChange],
  )

  return (
    <div className="space-y-space-xs">
      {/* A new editor for another node: undo never reaches the last one. */}
      <LexicalComposer key={nodeId} initialConfig={initialConfig}>
        <RichTextPlugin
          contentEditable={
            <PromptContent
              accessibilityProps={{
                id,
                'aria-label': ariaLabel ?? t('flow.prompt'),
                'aria-describedby':
                  [
                    ariaDescribedBy,
                    missingReferences.length > 0 && missingReferencesId,
                  ]
                    .filter(Boolean)
                    .join(' ') || undefined,
                'aria-invalid': ariaInvalid,
              }}
              showToolbar={showToolbar}
              multiLine={multiLine}
              onBlur={onBlur}
              placeholder={placeholder}
              pathAutoMergeEnabled={pathAutoMergeEnabled}
              onPathAutoMergeChange={setPathAutoMergeEnabled}
              toolbarAction={
                multiLine && onChange ? (
                  <PromptAssistAction value={value ?? ''} />
                ) : null
              }
            ></PromptContent>
          }
          placeholder={null}
          ErrorBoundary={LexicalErrorBoundary}
        />
        {/* Before the value arrives, so the loaded prompt is where undo stops. */}
        <HistoryPlugin />
        <ValueSyncPlugin value={value} options={resolvedOptions} />
        <VariablePickerMenuPlugin
          options={resolvedOptions}
        ></VariablePickerMenuPlugin>
        <PasteHandlerPlugin />
        <EnterKeyPlugin />
        <VariableOnChangePlugin
          onChange={onValueChange}
          enablePathQueryAutoMerge={pathAutoMergeEnabled}
        ></VariableOnChangePlugin>
      </LexicalComposer>
      {missingReferences.length > 0 ? (
        <p id={missingReferencesId} className="text-xs text-warning-fg">
          {t('common.missingVariables', {
            names: missingReferences.join(', '),
          })}
        </p>
      ) : null}
    </div>
  )
}

export type { VariableOptionGroup } from './types'
export {
  VariableNode,
  $createVariableNode,
  $isVariableNode,
} from './variable-node'

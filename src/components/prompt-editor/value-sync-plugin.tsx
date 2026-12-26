import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext'
import {
  $createLineBreakNode,
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  $getSelection,
  $isRangeSelection,
  CLEAR_HISTORY_COMMAND,
  COMMAND_PRIORITY_EDITOR,
  HISTORY_MERGE_TAG,
  HISTORY_PUSH_TAG,
} from 'lexical'
import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useFindAgentStructuredOutputLabel } from '@/pages/agent/hooks/use-build-structured-output'
import { ProgrammaticTag, REPLACE_PROMPT_COMMAND } from './constant'
import type { VariableOptionGroup, VariableOptionItem } from './types'
import {
  buildVariableOptionLookup,
  buildVariableOptionSignature,
  flattenVariableOptions,
  resolvePromptVariableOption,
} from './utils'
import { $createVariableNode } from './variable-node'

function normalizeEditorValue(value?: string) {
  return value ?? ''
}

type StructuredResolver = (
  value: string,
  flatOptions: VariableOptionItem[],
) => VariableOptionItem | undefined

function parseLineContent(
  line: string,
  paragraph: ReturnType<typeof $createParagraphNode>,
  optionLookup: ReturnType<typeof buildVariableOptionLookup>,
  flatOptions: VariableOptionItem[],
  resolveStructured: StructuredResolver,
) {
  const regex = /{([^}]*)}/g
  let match: RegExpExecArray | null
  let lastIndex = 0

  while ((match = regex.exec(line)) !== null) {
    const matchedValue = match[1]
    const index = match.index
    const matchedText = match[0]
    if (!matchedValue) {
      continue
    }

    if (index > lastIndex) {
      paragraph.append($createTextNode(line.slice(lastIndex, index)))
    }

    const option =
      optionLookup[matchedValue] ??
      resolvePromptVariableOption(matchedValue, flatOptions) ??
      resolveStructured(matchedValue, flatOptions)
    if (option) {
      paragraph.append(
        $createVariableNode(
          matchedValue,
          option.label,
          option.parentLabel,
          option.type,
          option.icon,
        ),
      )
    } else {
      paragraph.append($createTextNode(matchedText))
    }

    lastIndex = regex.lastIndex
  }

  if (lastIndex < line.length) {
    paragraph.append($createTextNode(line.slice(lastIndex)))
  }
}

function parseTextToNodes(
  value: string,
  optionLookup: ReturnType<typeof buildVariableOptionLookup>,
  flatOptions: VariableOptionItem[],
  resolveStructured: StructuredResolver,
) {
  const paragraph = $createParagraphNode()
  const lines = value.split('\n')

  lines.forEach((line, index) => {
    if (line) {
      parseLineContent(
        line,
        paragraph,
        optionLookup,
        flatOptions,
        resolveStructured,
      )
    }

    if (index < lines.length - 1) {
      paragraph.append($createLineBreakNode())
    }
  })

  return paragraph
}

type ValueSyncPluginProps = {
  value?: string
  options?: VariableOptionGroup[]
}

export function ValueSyncPlugin({ value, options = [] }: ValueSyncPluginProps) {
  const [editor] = useLexicalComposerContext()
  const previousValue = useRef('')
  const previousOptionSignature = useRef('')
  const findAgentStructuredOutputLabel = useFindAgentStructuredOutputLabel()

  const optionLookup = useMemo(
    () => buildVariableOptionLookup(options),
    [options],
  )
  const flatOptions = useMemo(
    () => flattenVariableOptions(options) as VariableOptionItem[],
    [options],
  )
  const optionSignature = useMemo(
    () => buildVariableOptionSignature(options),
    [options],
  )

  const resolveStructured = useMemo<StructuredResolver>(
    () => (value, flat) => {
      const resolved = findAgentStructuredOutputLabel(value, flat) as
        VariableOptionItem | undefined
      return resolved && typeof resolved.label === 'string'
        ? resolved
        : undefined
    },
    [findAgentStructuredOutputLabel],
  )

  const $setPrompt = useCallback(
    (text: string) => {
      const paragraph = parseTextToNodes(
        text,
        optionLookup,
        flatOptions,
        resolveStructured,
      )
      $getRoot().clear().append(paragraph)
    },
    [flatOptions, optionLookup, resolveStructured],
  )

  useEffect(
    () =>
      editor.registerCommand(
        REPLACE_PROMPT_COMMAND,
        (text) => {
          editor.update(
            () => {
              $setPrompt(text)
              $getRoot().selectEnd()
            },
            { tag: HISTORY_PUSH_TAG },
          )
          return true
        },
        COMMAND_PRIORITY_EDITOR,
      ),
    [$setPrompt, editor],
  )

  useEffect(() => {
    return editor.registerUpdateListener(({ editorState, tags }) => {
      if (tags.has(ProgrammaticTag)) return

      editorState.read(() => {
        const text = $getRoot().getTextContent()
        if (text !== previousValue.current) {
          previousValue.current = text
        }
      })
    })
  }, [editor])

  useEffect(() => {
    const nextValue = normalizeEditorValue(value)
    const valueChanged = nextValue !== previousValue.current
    const optionsChanged = optionSignature !== previousOptionSignature.current

    if (!valueChanged && !optionsChanged) {
      return
    }

    const currentValue = editor
      .getEditorState()
      .read(() => $getRoot().getTextContent())

    if (currentValue === nextValue && !optionsChanged) {
      previousValue.current = nextValue
      return
    }

    // Another text is a new start: undo must not bring back what it replaced.
    // It has to be cleared first, or the next edit would be the new start.
    if (currentValue !== nextValue)
      editor.dispatchCommand(CLEAR_HISTORY_COMMAND, undefined)
    editor.update(
      () => {
        $setPrompt(nextValue)
        if ($isRangeSelection($getSelection())) {
          $getRoot().selectEnd()
        }
      },
      { tag: [ProgrammaticTag, HISTORY_MERGE_TAG] },
    )
    previousValue.current = nextValue
    previousOptionSignature.current = optionSignature
  }, [$setPrompt, editor, optionSignature, value])

  return null
}

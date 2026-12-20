import { $getSelection, $isRangeSelection, type TextNode } from 'lexical'
import {
  appendPromptVariablePath,
  extractLeadingPromptVariablePath,
} from './utils'
import { $createVariableNode, $isVariableNode } from './variable-node'

export function mergeLeadingVariablePathTextNode(textNode: TextNode): boolean {
  const previousSibling = textNode.getPreviousSibling()

  if (!$isVariableNode(previousSibling)) {
    return false
  }

  const leadingPath = extractLeadingPromptVariablePath(
    textNode.getTextContent(),
  )
  if (!leadingPath?.remainingText) {
    return false
  }

  // A separator already in the prompt doesn't mean the path is complete.
  const selection = $getSelection()
  const caret =
    $isRangeSelection(selection) &&
    selection.isCollapsed() &&
    selection.anchor.key === textNode.getKey()
      ? selection.anchor.offset
      : null
  const consumed = leadingPath.pathSuffix.length
  if (caret !== null && caret <= consumed) return false

  const nextVariable = appendPromptVariablePath(
    {
      value: previousSibling.__value,
      label: previousSibling.__label,
      parentLabel: previousSibling.__parentLabel,
      icon: previousSibling.__icon,
      type: previousSibling.__dataType,
    },
    leadingPath.pathSuffix,
  )

  previousSibling.replace(
    $createVariableNode(
      nextVariable.value,
      nextVariable.label,
      nextVariable.parentLabel,
      nextVariable.type,
      nextVariable.icon,
    ),
  )
  textNode.setTextContent(leadingPath.remainingText)
  if (caret !== null) textNode.select(caret - consumed, caret - consumed)

  return true
}

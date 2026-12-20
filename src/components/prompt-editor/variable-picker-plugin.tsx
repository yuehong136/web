import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext'
import {
  LexicalTypeaheadMenuPlugin,
  MenuOption,
  type MenuRenderFn,
} from '@lexical/react/LexicalTypeaheadMenuPlugin'
import {
  $createTextNode,
  $getSelection,
  $isRangeSelection,
  COMMAND_PRIORITY_CRITICAL,
  TextNode,
} from 'lexical'
import type { ComponentPropsWithRef, JSX, ReactNode } from 'react'
import {
  useRef,
  useState,
  useId,
  useLayoutEffect,
  useCallback,
  useDeferredValue,
  useMemo,
} from 'react'
import { useTranslation } from 'react-i18next'
import * as ReactDOM from 'react-dom'
import { Variable } from 'lucide-react'

import { ScrollArea } from '@/components/ui/scroll-area'
import { $createVariableNode } from './variable-node'
import type { VariableOptionGroup, VariableOptionItem } from './types'
import {
  buildVariableSearchText,
  filterVariableOptionGroups,
  flattenVariableOptions,
} from './utils'

if (typeof document !== 'undefined') {
  void import('./index.css')
}

type MenuState = Parameters<MenuRenderFn<VariableMenuOption>>[1]

class VariableMenuOption extends MenuOption {
  label: string
  value: string
  parentLabel?: string
  variableIcon?: ReactNode
  type?: string
  groupTitle: string
  insertMode?: 'text' | 'variable'

  constructor({
    groupTitle,
    label,
    value,
    parentLabel,
    icon,
    type,
    insertMode,
  }: VariableOptionItem & { groupTitle: string }) {
    super(value)
    this.label = label
    this.value = value
    this.parentLabel = parentLabel
    this.variableIcon = icon
    this.type = type
    this.groupTitle = groupTitle
    this.insertMode = insertMode
  }

  // Lexical owns the listbox and keeps DOM focus in the editor. Its arrow
  // commands refer to these exact IDs and scroll the registered elements.
  getOptionProps(
    index: number,
    menu: MenuState,
  ): ComponentPropsWithRef<'button'> {
    return {
      ref: this.setRefElement,
      id: `typeahead-item-${index}`,
      type: 'button',
      role: 'option',
      tabIndex: -1,
      'aria-label': `${this.groupTitle} / ${this.label}`,
      'aria-selected': index === menu.selectedIndex,
      onMouseDown: (event) => event.preventDefault(),
      onMouseEnter: () => menu.setHighlightedIndex(index),
      onClick: () => menu.selectOptionAndCleanUp(this),
    }
  }
}

interface VariableMenuGroup {
  title: string
  options: VariableMenuOption[]
  offset: number
}

function VariablePickerGroup({
  group,
  menu,
}: {
  group: VariableMenuGroup
  menu: MenuState
}) {
  return (
    <fieldset className="min-w-0 space-y-[2px]">
      <legend className="max-w-full px-space-xs py-space-xs text-xs font-medium tracking-wide break-all text-fg-subtle uppercase">
        {group.title}
      </legend>
      {group.options.map((option, position) => (
        <button
          key={option.value}
          {...option.getOptionProps(group.offset + position, menu)}
          className="flex w-full cursor-pointer items-center justify-between gap-space-sm rounded-radius-sm px-space-sm py-space-xs text-left text-sm text-fg hover:bg-fill-hover focus-visible:bg-fill-hover aria-selected:bg-fill-hover"
        >
          <span className="min-w-0 flex-1 break-all" dir="ltr">
            {option.label}
          </span>
          <span className="shrink-0 text-xs text-fg-muted">{option.type}</span>
        </button>
      ))}
    </fieldset>
  )
}

function VariablePickerList({
  groups,
  menu,
  anchor,
}: {
  groups: VariableMenuGroup[]
  menu: MenuState
  anchor: HTMLElement
}) {
  const [editor] = useLexicalComposerContext()
  const { t } = useTranslation()
  const listLabelId = useId()

  // Lexical updates the active descendant on arrow commands, but a hover or
  // a filtered result can also change the selected index without a key press.
  const active =
    menu.selectedIndex == null ? undefined : menu.options[menu.selectedIndex]
  useLayoutEffect(() => {
    const textbox = editor.getRootElement()
    const id = active?.ref?.current?.id
    if (!textbox || !id) return
    textbox.setAttribute('aria-activedescendant', id)
    return () => {
      if (textbox.getAttribute('aria-activedescendant') === id) {
        textbox.removeAttribute('aria-activedescendant')
      }
    }
  }, [editor, active])

  // Lexical resets the anchor's default aria-label on every reposition.
  // Reference our localized label so a query change preserves its name.
  useLayoutEffect(() => {
    anchor.setAttribute('aria-labelledby', listLabelId)
    return () => anchor.removeAttribute('aria-labelledby')
  }, [anchor, listLabelId])

  return (
    <div className="space-y-space-sm">
      <span id={listLabelId} className="sr-only">
        {t('flow.insertVariable')}
      </span>
      {groups.map((group) => (
        <VariablePickerGroup
          key={group.options[0].value}
          group={group}
          menu={menu}
        />
      ))}
    </div>
  )
}

export interface VariablePickerMenuPluginProps {
  options?: VariableOptionGroup[]
}

export default function VariablePickerMenuPlugin({
  options = [],
}: VariablePickerMenuPluginProps): JSX.Element {
  const [editor] = useLexicalComposerContext()
  const searchable = useMemo(
    () => flattenVariableOptions(options).map(buildVariableSearchText),
    [options],
  )

  const triggerFn = useCallback(
    (text: string) => {
      const triggerRegex = /(^|\s|\()([/]((?:[^/\s()])*))$/
      const match = triggerRegex.exec(text)

      if (match === null) {
        return null
      }

      const mayLeadingWhitespace = match[1] ?? ''
      const replaceableString = match[2]
      const matchingString = match[3]

      if (!replaceableString || matchingString === undefined) {
        return null
      }

      // An empty Lexical menu can still own aria-controls and consume keys.
      // Only open the popup when the editor has a matching candidate.
      const query = matchingString.toLowerCase()
      if (!searchable.some((text) => text.includes(query))) return null

      return {
        leadOffset: match.index + mayLeadingWhitespace.length,
        matchingString,
        replaceableString,
      }
    },
    [searchable],
  )

  const [queryString, setQueryString] = useState('')
  const deferredQueryString = useDeferredValue(queryString)

  const { groupedOptions, flattenedOptions } = useMemo(() => {
    const groupedOptions: VariableMenuGroup[] = []
    const flattenedOptions: VariableMenuOption[] = []
    for (const group of filterVariableOptionGroups(
      options,
      deferredQueryString,
    )) {
      if (group.options.length === 0) continue
      const entries = group.options.map(
        (option) =>
          new VariableMenuOption({
            ...option,
            groupTitle: group.title,
            parentLabel: option.parentLabel ?? group.title,
          }),
      )
      groupedOptions.push({
        title: group.title,
        options: entries,
        offset: flattenedOptions.length,
      })
      flattenedOptions.push(...entries)
    }
    return { groupedOptions, flattenedOptions }
  }, [deferredQueryString, options])

  const scrollViewportRef = useRef<HTMLDivElement>(null)

  const stopCanvasGesturePropagation = useCallback(
    (event: React.SyntheticEvent) => {
      event.stopPropagation()
    },
    [],
  )

  const handlePointerDown = useCallback((event: React.PointerEvent) => {
    // Keep the caret while pressing the menu header or group labels. Touch
    // must remain free to pan the scroll viewport.
    if (event.pointerType === 'mouse') event.preventDefault()
    event.stopPropagation()
  }, [])

  const trapPopoverScroll = useCallback(
    (event: React.WheelEvent<HTMLDivElement>) => {
      const viewport = scrollViewportRef.current
      if (viewport) {
        viewport.scrollTop += event.deltaY
        viewport.scrollLeft += event.deltaX
      }
      event.preventDefault()
      event.stopPropagation()
    },
    [],
  )

  const onSelectOption = useCallback(
    (
      selectedOption: VariableMenuOption | null,
      nodeToRemove: TextNode | null,
      closeMenu: () => void,
    ) => {
      editor.update(() => {
        if (selectedOption === null) {
          return
        }

        if (selectedOption.insertMode === 'text') {
          if (nodeToRemove) {
            nodeToRemove.replace($createTextNode(selectedOption.value))
          } else {
            const selection = $getSelection()
            if ($isRangeSelection(selection)) {
              selection.insertText(selectedOption.value)
            }
          }
          closeMenu()
          return
        }

        const variableNode = $createVariableNode(
          selectedOption.value,
          selectedOption.label,
          selectedOption.parentLabel ?? selectedOption.groupTitle,
          selectedOption.type,
          selectedOption.variableIcon,
        )

        // Prefer nodeToRemove.replace because it works even when the
        // ContentEditable has lost focus (so $getSelection() is null).
        // React Flow's canvas can steal focus when the popover is clicked;
        // without this fallback the `/` text is never consumed and the
        // typeahead re-opens — which looks like the picker "refreshing".
        if (nodeToRemove) {
          nodeToRemove.replace(variableNode)
          variableNode.selectNext()
        } else {
          const selection = $getSelection()
          if ($isRangeSelection(selection)) {
            selection.insertNodes([variableNode])
          }
        }

        closeMenu()
      })
    },
    [editor],
  )

  const renderMenu: MenuRenderFn<VariableMenuOption> = (
    anchorElementRef,
    menu,
  ) => {
    const anchor = anchorElementRef.current
    if (!anchor) return null

    return ReactDOM.createPortal(
      <div
        className="typeahead-popover nodrag nopan nowheel flex w-80 max-w-[calc(100dvw-2rem)] flex-col overflow-hidden rounded-radius-md border border-line bg-overlay shadow-lg"
        onWheelCapture={trapPopoverScroll}
        onPointerDown={handlePointerDown}
        onTouchStart={stopCanvasGesturePropagation}
        onTouchMove={stopCanvasGesturePropagation}
      >
        <div
          aria-hidden
          className="flex items-center gap-space-xs border-b border-line px-space-sm py-space-xs"
        >
          <Variable className="size-3.5 text-fg-muted" />
          <span className="text-xs text-fg-muted">
            {queryString ? `/${queryString}` : '/'}
          </span>
        </div>
        <ScrollArea
          className="typeahead-popover-scroll min-h-0 flex-1"
          viewportClassName="typeahead-popover-scroll-viewport max-h-[min(16rem,40dvh)] p-space-xs"
          viewportRef={scrollViewportRef}
        >
          <VariablePickerList
            groups={groupedOptions}
            menu={menu}
            anchor={anchor}
          />
        </ScrollArea>
      </div>,
      anchor,
    )
  }

  return (
    <LexicalTypeaheadMenuPlugin<VariableMenuOption>
      commandPriority={COMMAND_PRIORITY_CRITICAL}
      onQueryChange={(query) => setQueryString(query?.toLowerCase() ?? '')}
      onSelectOption={onSelectOption}
      triggerFn={triggerFn}
      options={flattenedOptions}
      preselectFirstItem={flattenedOptions.length > 0}
      menuRenderFn={flattenedOptions.length ? renderMenu : undefined}
    />
  )
}

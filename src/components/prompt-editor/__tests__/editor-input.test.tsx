// @vitest-environment jsdom

import { LexicalComposer } from '@lexical/react/LexicalComposer'
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext'
import { ContentEditable } from '@lexical/react/LexicalContentEditable'
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary'
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin'
import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  PASTE_COMMAND,
} from 'lexical'
import type { LexicalEditor } from 'lexical'
import { act, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { installFloatingDom } from '@/components/ui/__tests__/helpers/floating-dom'
import { EnterKeyPlugin } from '../enter-key-plugin'
import { PasteHandlerPlugin } from '../paste-handler-plugin'

const caretRect = Object.getOwnPropertyDescriptor(
  Range.prototype,
  'getBoundingClientRect',
)

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('scrollBy', vi.fn())
  Object.defineProperty(Range.prototype, 'getBoundingClientRect', {
    configurable: true,
    value: () => new DOMRect(15, 20, 2, 16),
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
  if (caretRect)
    Object.defineProperty(Range.prototype, 'getBoundingClientRect', caretRect)
  else Reflect.deleteProperty(Range.prototype, 'getBoundingClientRect')
})

it('retains Chinese composition and multiline paste with the prompt input plugins', async () => {
  vi.stubGlobal('DragEvent', class extends Event {})
  vi.stubGlobal('ClipboardEvent', class extends Event {})
  let editor: LexicalEditor | undefined
  function CaptureEditor() {
    const [instance] = useLexicalComposerContext()
    useEffect(() => {
      editor = instance
    }, [instance])
    return null
  }
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  try {
    await act(async () => {
      root.render(
        <LexicalComposer
          initialConfig={{
            namespace: 'PromptInputTest',
            onError: (error) => {
              throw error
            },
          }}
        >
          <RichTextPlugin
            contentEditable={<ContentEditable />}
            ErrorBoundary={LexicalErrorBoundary}
          />
          <EnterKeyPlugin />
          <PasteHandlerPlugin />
          <CaptureEditor />
        </LexicalComposer>,
      )
    })
    const instance = editor!
    const editable = container.querySelector<HTMLElement>('[contenteditable]')!
    await act(async () => {
      instance.update(
        () => {
          $getRoot()
            .clear()
            .append($createParagraphNode().append($createTextNode('开始')))
          $getRoot().selectEnd()
        },
        { discrete: true },
      )
      editable.focus()
    })
    await act(async () => {
      editable.dispatchEvent(
        new CompositionEvent('compositionstart', { bubbles: true }),
      )
    })
    expect(instance.isComposing()).toBe(true)
    await act(async () => {
      const text = editable.querySelector('[data-lexical-text]')!.firstChild!
      text.textContent = '开始中文'
      const selection = window.getSelection()!
      selection.collapse(text, '开始中文'.length)
      editable.dispatchEvent(
        new InputEvent('input', {
          bubbles: true,
          inputType: 'insertCompositionText',
          data: '中文',
          isComposing: true,
        }),
      )
      editable.dispatchEvent(
        new CompositionEvent('compositionend', { bubbles: true, data: '中文' }),
      )
    })
    expect(instance.isComposing()).toBe(false)
    expect(
      instance.getEditorState().read(() => $getRoot().getTextContent()),
    ).toBe('开始中文')

    await act(async () => {
      instance.dispatchCommand(
        PASTE_COMMAND,
        new InputEvent('beforeinput', { inputType: 'insertFromPaste' }),
      )
    })
    expect(
      instance.getEditorState().read(() => $getRoot().getTextContent()),
    ).toBe('开始中文')
    await act(async () => {
      const paste = new Event('paste', { bubbles: true, cancelable: true })
      Object.defineProperty(paste, 'clipboardData', {
        value: { getData: () => '第一行\n第二行' },
      })
      editable.dispatchEvent(paste)
      expect(paste.defaultPrevented).toBe(true)
    })
    expect(
      instance.getEditorState().read(() => $getRoot().getTextContent()),
    ).toBe('开始中文第一行\n第二行')
  } finally {
    await act(async () => root.unmount())
    container.remove()
  }
})

vi.mock('@/pages/agent/hooks/use-get-begin-query', () => ({
  useBuildPromptVariableOptions: () => [],
}))
// The first PromptEditor import (Lexical) is slow on a loaded machine.
it(
  'forwards form IDs and accessibility state to the editable textbox',
  { timeout: 60_000 },
  async () => {
    const { PromptEditor } = await import('..')
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    try {
      await act(async () =>
        root.render(
          <PromptEditor
            value="Task"
            showToolbar={false}
            id="browser-task"
            aria-label="Browser task"
            aria-describedby="browser-task-error"
            aria-invalid={true}
          />,
        ),
      )
      const editable =
        container.querySelector<HTMLElement>('[contenteditable]')!
      expect(editable.id).toBe('browser-task')
      expect(editable.getAttribute('aria-label')).toBe('Browser task')
      expect(editable.getAttribute('aria-describedby')).toBe(
        'browser-task-error',
      )
      expect(editable.getAttribute('aria-invalid')).toBe('true')
      editable.focus()
      expect(document.activeElement).toBe(editable)
      await act(async () =>
        root.render(
          <PromptEditor
            showToolbar={false}
            value="{missing@value}"
            aria-describedby="browser-task-error"
          />,
        ),
      )
      const descriptions =
        editable.getAttribute('aria-describedby')?.split(' ') ?? []
      expect(descriptions[0]).toBe('browser-task-error')
      expect(document.getElementById(descriptions[1])?.textContent).toContain(
        'missing@value',
      )
    } finally {
      await act(async () => root.unmount())
      container.remove()
    }
  },
)

it('connects the switch label and selects a variable with editor focus and arrow keys', async () => {
  const { PromptEditor } = await import('..')
  const { setProductLanguage } = await import('@/locales/i18n')
  await setProductLanguage('en-US')
  const restoreDom = installFloatingDom()
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  const onChange = vi.fn()
  try {
    await act(async () =>
      root.render(
        <PromptEditor
          multiLine={false}
          onChange={onChange}
          options={['First', 'Second'].map((title) => ({
            title,
            label: title,
            options: [{ label: 'Answer', value: `${title}@answer` }],
          }))}
        />,
      ),
    )
    const toggle =
      container.querySelector<HTMLButtonElement>('[role="switch"]')!
    const label = container.querySelector('label')!
    expect(label.control).toBe(toggle)
    expect(toggle.getAttribute('aria-checked')).toBe('true')
    await act(async () => label.click())
    expect(toggle.getAttribute('aria-checked')).toBe('false')
    const editor = container.querySelector<HTMLElement>('[role="textbox"]')!
    expect(editor.getAttribute('aria-label')).toBe('Prompt')
    expect(editor.getAttribute('aria-autocomplete')).toBe('list')
    const insert = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Insert variable"]',
    )!
    await act(async () => {
      editor.focus()
      insert.click()
    })
    const activeOption = () =>
      document.getElementById(
        editor.getAttribute('aria-activedescendant') || '',
      )
    const list = document.getElementById(
      editor.getAttribute('aria-controls') || '',
    )
    expect(list?.getAttribute('role')).toBe('listbox')
    const listLabel = document.getElementById(
      list?.getAttribute('aria-labelledby') || '',
    )
    expect(listLabel?.textContent).toBe('Insert variable')
    expect(activeOption()?.getAttribute('aria-label')).toBe('First / Answer')
    const press = async (key: string) => {
      await act(async () => {
        editor.dispatchEvent(
          new KeyboardEvent('keydown', {
            bubbles: true,
            cancelable: true,
            key,
          }),
        )
      })
    }
    await press('ArrowDown')
    expect(document.activeElement).toBe(editor)
    expect(activeOption()?.getAttribute('aria-label')).toBe('Second / Answer')
    expect(list?.querySelectorAll('[aria-selected=true]')).toHaveLength(1)
    await press('Enter')
    expect(onChange).toHaveBeenLastCalledWith(' {Second@answer}')
    expect(editor.hasAttribute('aria-activedescendant')).toBe(false)
    expect(editor.hasAttribute('aria-controls')).toBe(false)
  } finally {
    await act(async () => root.unmount())
    container.remove()
    restoreDom()
  }
})

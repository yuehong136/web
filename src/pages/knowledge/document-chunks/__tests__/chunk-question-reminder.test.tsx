import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setProductLanguage } from '@/locales/i18n'
import { ChunkEditOverlay } from '../components/chunk-edit-overlay'
import type { ChunkData } from '../types'

const UNCHANGED = 'the questions did not'
const CLEARED = 'Questions cleared'

let root: Root
let container: HTMLDivElement
const save = vi.fn<(content: string, questions: string[]) => void>()

const Editor = ({ questions }: { questions: string[] }) => {
  const chunk = {
    chunk_id: 'a',
    doc_id: 'doc',
    docnm_kwd: 'report.pdf',
    img_id: '',
    positions: [],
    available_int: 1,
    content_with_weight: 'One year of warranty.',
    important_kwd: [],
    question_kwd: questions,
  } as unknown as ChunkData
  const [content, setContent] = useState(chunk.content_with_weight)
  const [asked, setAsked] = useState(questions)
  return (
    <ChunkEditOverlay
      selectedChunk={chunk}
      editingChunkContent={content}
      onEditingChunkContentChange={setContent}
      editingImportantKwd={[]}
      onEditingImportantKwdChange={() => undefined}
      weightFields={{ rows: [], change: () => undefined, valid: true }}
      editingQuestionKwd={asked}
      onEditingQuestionKwdChange={setAsked}
      editingImage={[]}
      onEditingImageChange={() => undefined}
      isMarkdownPreview={false}
      onMarkdownPreviewChange={() => undefined}
      onCancel={() => undefined}
      onSave={() => save(content, asked)}
      onPreviewImage={() => undefined}
    />
  )
}

const button = (name: string) =>
  [...container.querySelectorAll('button')].find(
    (item) => (item.getAttribute('aria-label') ?? item.textContent) === name,
  )
const press = (name: string) =>
  act(async () => {
    button(name)!.focus()
    button(name)!.click()
  })
const type = (value: string) =>
  act(async () => {
    const field = container.querySelector('textarea')!
    Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      'value',
    )!.set!.call(field, value)
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
/** Other parts of the editor announce things too; only this one has buttons. */
const reminder = () =>
  [...container.querySelectorAll('output')].find((item) =>
    item.querySelector('button'),
  )?.textContent ?? ''
const open = (questions: string[]) =>
  act(async () => root.render(<Editor questions={questions} />))

beforeEach(async () => {
  await setProductLanguage('en-US')
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  Element.prototype.scrollIntoView = vi.fn()
  save.mockReset()
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

it('says that the questions are still the old ones once the text changes', async () => {
  await open(['How long is the warranty?'])
  expect(reminder()).toBe('')

  await type('  One year\nof warranty. ')
  expect(reminder()).toBe('')

  await type('Two years of warranty.')
  expect(reminder()).toContain(UNCHANGED)

  await type('One year of warranty.')
  expect(reminder()).toBe('')
})

it('never stands in the way of saving with the old questions', async () => {
  await open(['How long is the warranty?'])
  await type('Two years of warranty.')
  await press('Save')
  expect(save).toHaveBeenCalledWith('Two years of warranty.', [
    'How long is the warranty?',
  ])
})

it('clears the questions and brings them back, with the keyboard still there', async () => {
  const questions = ['How long is the warranty?', 'Is it one year?']
  await open(questions)
  await type('Two years of warranty.')

  await press('Clear questions')
  expect(reminder()).toContain(CLEARED)
  expect(document.activeElement).toBe(button('Restore questions'))
  await press('Save')
  expect(save).toHaveBeenLastCalledWith('Two years of warranty.', [])

  await press('Restore questions')
  expect(reminder()).toContain(UNCHANGED)
  await press('Save')
  expect(save).toHaveBeenLastCalledWith('Two years of warranty.', questions)
})

it('leads to the questions, and is done once one of them is changed', async () => {
  await open(['How long is the warranty?', 'Is it one year?'])
  await type('Two years of warranty.')

  await press('Show questions')
  const group = container.querySelector('fieldset:focus')!
  expect(group.textContent).toContain('Is it one year?')

  const remove = [...group.querySelectorAll('button')].filter(
    (item) => item.getAttribute('aria-label') === 'Remove',
  )
  expect(remove).toHaveLength(2)
  await act(async () => remove[1].click())
  expect(group.textContent).not.toContain('Is it one year?')
  expect(reminder()).toBe('')
})

it('has nothing to say about a chunk without questions', async () => {
  await open([])
  await type('Two years of warranty.')
  expect(reminder()).toBe('')
})

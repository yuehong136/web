import { act } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { agentAPI } from '@/api/agent'
import { setProductLanguage } from '@/locales/i18n'
import type { BeginQuery } from '../../../types'
import { AwaitingInputForm } from '../awaiting-input-form'
import { SubmittedAnswers } from '../submitted-answers'

const ask = (
  key: string,
  type: string,
  rest: Partial<BeginQuery> = {},
): BeginQuery => ({
  key,
  name: key,
  type,
  value: null,
  optional: false,
  ...rest,
})

const view = createReactHarness()
const submit = vi.fn()
const client = new QueryClient()
const render = (inputs: BeginQuery[], loading = false) =>
  view.render(
    <QueryClientProvider client={client}>
      <AwaitingInputForm
        canvasId="canvas"
        inputs={inputs}
        loading={loading}
        onSubmit={submit}
      />
    </QueryClientProvider>,
  )

const all = <T extends Element = HTMLElement>(selector: string) => [
  ...document.querySelectorAll<T>(selector),
]
const question = (index: number) => all(`[data-question="${index}"]`)[0]
const cards = (index: number) => all(`[data-question="${index}"] [role=radio]`)
const chosen = (index: number) =>
  cards(index).findIndex((card) => card.getAttribute('aria-checked') === 'true')
const type = (field: Element, value: string) =>
  act(async () => {
    const prototype =
      field instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(field, value)
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
const press = (
  key: string,
  target: Element = document.body,
  init: KeyboardEventInit = {},
) =>
  act(async () => {
    target.dispatchEvent(
      new KeyboardEvent('keydown', {
        key,
        bubbles: true,
        cancelable: true,
        ...init,
      }),
    )
  })
const send = () =>
  act(async () => all<HTMLButtonElement>('button[type=submit]')[0].click())

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
})
afterEach(async () => {
  await view.cleanup()
  submit.mockClear()
  vi.unstubAllGlobals()
})

it('sends what the server filled in as it came, in its order and shape', async () => {
  const fields = [
    ask('data', 'object', { value: { nested: [true, 0] } }),
    ask('rows', 'object', { value: [{ id: 1 }] }),
    ask('count', 'integer', { value: 0, order: 3 }),
    ask('ratio', 'float', { value: 2.5 }),
    ask('accepted', 'boolean', { value: false }),
    ask('plan', 'options', { value: 2, options: [1, 2, 3] }),
    ask('note', 'line', { value: 'Resume here' }),
    ask('files', 'file', { value: [{ id: 'f', name: 'a.pdf' }] }),
  ]
  await render(fields)
  expect(
    all<HTMLInputElement>('input[type=number]').map((x) => x.value),
  ).toEqual(['0', '2.5'])
  await send()
  expect(submit).toHaveBeenCalledExactlyOnceWith(fields)
})

it('fills in nothing by itself, and leaves out nothing that is required', async () => {
  await render([
    ask('count', 'number'),
    ask('accepted', 'boolean'),
    ask('note', 'paragraph'),
  ])
  expect(all<HTMLInputElement>('input[type=number]')[0].value).toBe('')
  expect(chosen(1)).toBe(-1)
  expect(document.querySelector('[aria-invalid]')).toBeNull()

  await send()
  expect(submit).not.toHaveBeenCalled()
  expect(document.activeElement).toBe(all('input[type=number]')[0])
  expect(all('output')[0].textContent).toContain('3 questions')
  for (const index of [0, 1, 2]) {
    const field = question(index)!.querySelector('[aria-invalid=true]')!
    expect(
      document.getElementById(field.getAttribute('aria-describedby')!)
        ?.textContent,
    ).toBe(index === 1 ? 'Choose one' : 'This still needs an answer')
  }

  // A mark goes as soon as its question is answered.
  await type(all('input[type=number]')[0], '12')
  expect(question(0)!.querySelector('[aria-invalid=true]')).toBeNull()
  await send()
  expect(document.activeElement).toBe(cards(1)[0])

  await act(async () => cards(1)[1].click())
  await type(all('textarea')[0], ' fine ')
  await send()
  expect(submit.mock.calls[0][0].map(({ value }: BeginQuery) => value)).toEqual(
    [12, false, 'fine'],
  )
})

// The backend compares the value with a number and fails on null: a published
// flow gets what the form sent before the questions could stay open.
it('sends an optional number or yes/no that is left open as 0 or no', async () => {
  await render([
    ask('number', 'number', { optional: true }),
    ask('integer', 'integer', { optional: true }),
    ask('float', 'float', { optional: true }),
    ask('accepted', 'boolean', { optional: true }),
  ])
  await send()
  const sent: BeginQuery[] = submit.mock.calls[0][0]
  expect(sent.map(({ value }) => value)).toEqual([0, 0, 0, false])

  // What stays in the conversation is what was sent.
  await view.render(<SubmittedAnswers answers={sent} />)
  await act(async () => all('button')[0].click())
  expect(all('dl')[0].textContent).toBe('number0integer0float0acceptedNo')
})

it('says next to an open optional question what leaving it open means', async () => {
  const hint = (index: number) => {
    const field = question(index)!.querySelector(
      'input[type=number], [role=radiogroup]',
    )!
    const id = field.getAttribute('aria-describedby')
    return id && document.getElementById(id)?.textContent
  }
  await render([
    ask('count', 'number', { optional: true }),
    ask('accepted', 'boolean', { optional: true }),
    ask('filled', 'integer', { optional: true, value: 3 }),
    ask('needed', 'number'),
    ask('note', 'line', { optional: true }),
  ])
  expect([0, 1, 2, 3].map(hint)).toEqual([
    'counts as 0 if left empty',
    'counts as No if not chosen',
    null,
    null,
  ])
  expect(question(4)!.textContent).toBe('noteOptional')

  await type(question(0)!.querySelector('input')!, '0')
  await act(async () => cards(1)[1].click())
  await type(question(2)!.querySelector('input')!, '')
  expect([0, 1, 2].map(hint)).toEqual([null, null, 'counts as 0 if left empty'])
  await type(question(0)!.querySelector('input')!, '')
  await act(async () =>
    all('button')
      .find(({ textContent }) => textContent === 'Clear')!
      .click(),
  )
  expect([0, 1].map(hint)).toEqual([
    'counts as 0 if left empty',
    'counts as No if not chosen',
  ])
})

it('takes an emptied number and an unchosen answer for no answer', async () => {
  await render([
    ask('count', 'number', { value: 7, optional: true }),
    ask('accepted', 'boolean', { value: true, optional: true }),
    ask('plan', 'options', { options: ['a', 'b'], optional: true }),
  ])
  await type(all('input[type=number]')[0], '')
  await act(async () =>
    all('button')
      .find(({ textContent }) => textContent === 'Clear')!
      .click(),
  )
  expect(chosen(1)).toBe(-1)
  await send()
  expect(submit.mock.calls[0][0].map(({ value }: BeginQuery) => value)).toEqual(
    [0, false, ''],
  )
})

it('asks again for a number with decimals where only whole ones fit', async () => {
  await render([ask('count', 'integer')])
  await type(all('input[type=number]')[0], '2.5')
  await send()
  expect(submit).not.toHaveBeenCalled()
  expect(question(0)!.textContent).toContain('Enter a whole number')
})

it('shows up to six options as cards and more of them as a list', async () => {
  const options = ['a', 'b', 'c', 'd', 'e', 'f', 'g']
  await render([
    ask('few', 'options', { options: options.slice(0, 6) }),
    ask('many', 'options', { options }),
  ])
  expect(cards(0)).toHaveLength(6)
  expect(cards(1)).toHaveLength(0)
  expect(question(1)!.querySelector('[role=combobox]')).not.toBeNull()
})

it('picks with the number keys, for the question at hand', async () => {
  await render([
    ask('note', 'line'),
    ask('plan', 'options', { options: ['small', 'large'] }),
    ask('accepted', 'boolean'),
  ])
  // Out of range for the first open question, which is the one addressed.
  await press('3')
  expect([chosen(1), chosen(2)]).toEqual([-1, -1])
  await press('2')
  expect([chosen(1), chosen(2)]).toEqual([1, -1])
  expect(document.activeElement).toBe(cards(1)[1])
  // The focus stays with the question, and so do the keys.
  await press('1', document.activeElement!)
  expect([chosen(1), chosen(2)]).toEqual([0, -1])
  await act(async () => cards(2)[0].focus())
  await press('2', document.activeElement!)
  expect([chosen(1), chosen(2)]).toEqual([0, 1])
})

it('leaves digits alone that are typed, composed or meant for something else', async () => {
  await render([
    ask('note', 'line'),
    ask('many', 'options', { options: ['1', '2', '3', '4', '5', '6', '7'] }),
    ask('accepted', 'boolean'),
  ])
  const outside = document.createElement('button')
  document.body.append(outside)
  const field = question(0)!.querySelector('input')!
  await press('1', field)
  await press('1', question(1)!.querySelector('[role=combobox]')!)
  await press('1', outside)
  await press('1', document.body, { isComposing: true })
  await press('1', document.body, { ctrlKey: true })
  await press('1', document.body, { repeat: true })
  expect(chosen(2)).toBe(-1)
  outside.remove()

  await render(
    [ask('note', 'line'), ask('many', 'line'), ask('accepted', 'boolean')],
    true,
  )
  await press('1')
  expect(chosen(2)).toBe(-1)
})

it('keeps what was typed when the history brings the same questions anew', async () => {
  const inputs = () => [ask('note', 'line')]
  await render(inputs())
  await type(question(0)!.querySelector('input')!, 'half an ans')
  await render(inputs())
  expect(question(0)!.querySelector('input')!.value).toBe('half an ans')
})

it('keeps half a form while its request waits, and for no other request', async () => {
  const waiting = [
    ask('note', 'line'),
    ask('plan', 'options', { options: ['a', 'b'] }),
  ]
  await render(waiting)
  await type(question(0)!.querySelector('input')!, 'half an ans')
  await act(async () => cards(1)[1].click())
  // The panel around it closes, and opens again.
  await view.render(null)
  await render(waiting)
  expect(question(0)!.querySelector('input')!.value).toBe('half an ans')
  expect(chosen(1)).toBe(1)

  // The same questions of another run, agent or account start empty.
  await view.render(null)
  await render(waiting.map((input) => ({ ...input })))
  expect(question(0)!.querySelector('input')!.value).toBe('')
  expect(chosen(1)).toBe(-1)
})

it('takes a number field that comes back empty for no answer', async () => {
  const waiting = [ask('count', 'number', { value: 7, optional: true })]
  await render(waiting)
  // The browser keeps text that is no number, such as "-", to itself.
  const field = all<HTMLInputElement>('input[type=number]')[0]
  Object.defineProperty(field, 'validity', { value: { badInput: true } })
  await type(field, '')
  await send()
  expect(submit).not.toHaveBeenCalled()

  await view.render(null)
  await render(waiting)
  expect(all<HTMLInputElement>('input[type=number]')[0].value).toBe('')
  await send()
  expect(submit.mock.calls[0][0][0].value).toBe(0)
})

it.each([
  ['while the panel is closed', false],
  ['after it is open again', true],
])('keeps a file that is uploaded %s', async (_, reopened) => {
  let uploaded = (_files: unknown) => {}
  vi.spyOn(agentAPI, 'uploadFile').mockReturnValue(
    new Promise((resolve) => (uploaded = resolve)) as never,
  )
  const waiting = [ask('proof', 'file'), ask('note', 'line')]
  await render(waiting)
  const picker = all<HTMLInputElement>('input[type=file]')[0]
  Object.defineProperty(picker, 'files', { value: [new File(['x'], 'a.pdf')] })
  await act(async () => {
    picker.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await view.render(null)
  if (reopened) await render(waiting)
  await act(async () => uploaded([{ id: 'f1', name: 'a.pdf' }]))
  if (!reopened) await render(waiting)
  expect(question(0)!.textContent).toContain('a.pdf')
})

it('folds the sent form into the answers that were given', async () => {
  await view.render(
    <SubmittedAnswers
      answers={[
        ask('Count', 'number', { value: 0 }),
        ask('Agree', 'boolean', { value: false }),
        ask('Note', 'line', { value: '', optional: true }),
        ask('Files', 'file', { value: [{ id: '1', name: 'a.pdf' }] }),
        ask('Data', 'object', { value: { a: 1 } }),
      ]}
    />,
  )
  const text = () => all('dl')[0].textContent
  expect(text()).toBe('Count0AgreeNoFilesa.pdf')
  await act(async () => all('button')[0].click())
  expect(text()).toBe('Count0AgreeNoFilesa.pdfData{"a":1}')

  await view.render(
    <SubmittedAnswers answers={[ask('Note', 'line', { value: '' })]} />,
  )
  expect(document.body.textContent).toContain('Sent without answers')
})

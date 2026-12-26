import { expect, it } from 'vitest'
import { markDocxFields, showDocxValues } from '../docx-fields'

const documentOf = (body: string) =>
  new DOMParser().parseFromString(
    `<div class="docx-wrapper">${body}</div>`,
    'text/html',
  )

it('puts the values of the form in the place of their placeholders', () => {
  const doc = documentOf(
    '<p><span>Between {{ party }} and {{party}}, for {{amount}}.</span></p>' +
      '<p><span>Signed {{date}}</span></p>',
  )
  const fields = markDocxFields(doc, ['party', 'amount'])
  const text = () => doc.querySelector('.docx-wrapper')!.textContent

  showDocxValues(fields, { party: 'Acme', amount: '' }, null)
  expect(text()).toBe('Between Acme and Acme, for {{amount}}.Signed {{date}}')
  expect(doc.querySelectorAll('mark[data-filled]')).toHaveLength(2)

  showDocxValues(fields, { party: 'Acme Ltd', amount: '12' }, 'amount')
  expect(text()).toBe('Between Acme Ltd and Acme Ltd, for 12.Signed {{date}}')
  expect(doc.querySelector('mark[data-active]')?.textContent).toBe('12')

  showDocxValues(fields, { party: '', amount: '' }, null)
  expect(text()).toContain('{{party}} and {{party}}, for {{amount}}.')
})

it('finds a placeholder Word has split over several runs', () => {
  const doc = documentOf(
    '<p><b>Name: {{</b><i>full</i><span> name}} / {{ci</span><span>ty}}!</span></p>',
  )
  const fields = markDocxFields(doc, ['full name', 'city'])
  showDocxValues(fields, { 'full name': 'Ada', city: 'London' }, null)
  expect(doc.querySelector('p')!.textContent).toBe('Name: Ada / London!')
  // The value takes the format its placeholder starts with.
  expect(doc.querySelector('b mark')?.textContent).toBe('Ada')
})

it('writes a value as text, whatever it contains', () => {
  const doc = documentOf('<p>{{note}}</p>')
  const fields = markDocxFields(doc, ['note'])
  showDocxValues(fields, { note: '<img src=x onerror=alert(1)>' }, null)
  expect(doc.querySelector('img')).toBeNull()
  expect(doc.querySelector('p')!.textContent).toBe(
    '<img src=x onerror=alert(1)>',
  )
})

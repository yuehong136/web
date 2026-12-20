import { act, useState } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createReactHarness } from '@/components/ui/__tests__/helpers/react-harness'
import { setProductLanguage } from '@/locales/i18n'
import { BeginQueryType } from '../../constant'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import { ShareParameterDialog } from '../share-parameter-dialog'
import { ShareInputField } from '../share-input-field'
import {
  buildInitialShareValues,
  buildShareInputsPayload,
  getShareInputEntries,
  type ShareFormValues,
} from '../utils'

const { render, cleanup } = createReactHarness()
beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
})
afterEach(async () => {
  await cleanup()
  vi.unstubAllGlobals()
})
const fields = {
  enabled: { type: BeginQueryType.Boolean, label: 'Publish', value: 'true' },
  limit: {
    type: BeginQueryType.Integer,
    label: 'Limit',
    description: 'Maximum rows',
  },
  mode: {
    type: BeginQueryType.Options,
    label: 'Mode',
    options: [false, 0, 'all'],
  },
}
it('preserves false and zero from widget presets, edits and cleared number fields', async () => {
  let current!: ShareFormValues
  function Inputs() {
    const [values, setValues] = useState(() =>
      buildInitialShareValues(fields, { enabled: 'false' }),
    )
    current = values
    return getShareInputEntries(fields).map(({ field, key }) => (
      <ShareInputField
        key={key}
        fieldKey={key}
        field={field}
        value={values[key]}
        onChange={(name, value) =>
          setValues((previous) => ({ ...previous, [name]: value }))
        }
        onUpload={vi.fn()}
      />
    ))
  }
  await render(<Inputs />)
  const control = (name: string) =>
    Array.from(document.querySelectorAll('label')).find(
      (label) => label.textContent === name,
    )?.control
  const checkbox = control('Publish') as HTMLInputElement
  const limit = control('Limit') as HTMLInputElement
  const mode = control('Mode') as HTMLSelectElement
  expect(checkbox.checked).toBe(false)
  expect(mode.value).toBe('false')
  expect(limit.value).toBe('')
  expect(
    document.getElementById(limit.getAttribute('aria-describedby')!)
      ?.textContent,
  ).toBe('Maximum rows')
  const setLimit = (value: string) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )!.set!.call(limit, value)
      limit.dispatchEvent(new Event('input', { bubbles: true }))
    })
  await setLimit('0')
  await act(async () => {
    mode.value = '0'
    mode.dispatchEvent(new Event('change', { bubbles: true }))
  })
  expect(current).toEqual({ enabled: false, limit: 0, mode: '0' })
  const payload = buildShareInputsPayload(fields, current)
  expect(payload.enabled.value).toBe(false)
  expect(payload.limit.value).toBe(0)
  expect(payload.mode.value).toBe('0')
  await setLimit('')
  expect(current.limit).toBe('')
  await act(async () => checkbox.click())
  expect(current.enabled).toBe(true)
})
it('understands checked and unchecked presets without applying them to string options', () => {
  expect(buildInitialShareValues(fields).enabled).toBe(true)
  for (const preset of ['0', 'false', 'FALSE', ''])
    expect(buildInitialShareValues(fields, { enabled: preset }).enabled).toBe(
      false,
    )
  for (const preset of ['1', 'true', 'TRUE'])
    expect(buildInitialShareValues(fields, { enabled: preset }).enabled).toBe(
      true,
    )
  expect(buildInitialShareValues(fields, { mode: 'false' }).mode).toBe('false')
})

it('returns focus to the first missing parameter and applies the error to that field only', async () => {
  const native = stubNativeDialog()
  const submit = vi.fn()
  const entries = getShareInputEntries(fields)
  const form = (limit: number | string) => (
    <ShareParameterDialog
      open
      title="Parameters"
      description="Set the inputs"
      entries={entries}
      values={{ enabled: false, limit, mode: '0' }}
      confirmLabel="Apply"
      onOpenChange={vi.fn()}
      onChange={vi.fn()}
      onUpload={vi.fn()}
      onSubmit={submit}
    />
  )
  try {
    await render(form(''))
    const confirm = Array.from(document.querySelectorAll('dialog button')).find(
      (b) => b.textContent === 'Apply',
    ) as HTMLButtonElement
    const number = document.querySelector('input[type="number"]')
    for (let i = 0; i < 2; i++) {
      await act(async () => {
        confirm.focus()
        confirm.click()
      })
      expect(document.activeElement).toBe(number)
      expect(document.querySelectorAll('[aria-invalid="true"]')).toHaveLength(1)
      const notice = document.querySelector('[role="alert"]')!
      expect(number?.getAttribute('aria-describedby')?.split(' ')).toContain(
        notice.id,
      )
      expect(submit).not.toHaveBeenCalled()
    }
    await render(form(0))
    expect(document.querySelector('[role="alert"]')).toBeNull()
    await act(async () => confirm.click())
    expect(submit).toHaveBeenCalledTimes(1)
  } finally {
    await cleanup()
    native.restore()
  }
})

it('keeps widget JSON presets editable and sends only parsed objects or arrays', async () => {
  const native = stubNativeDialog()
  const submit = vi.fn()
  const inputs = {
    data: { type: 'object', name: 'Data', value: { id: 1 } },
    optional: { type: 'object', optional: true },
  }
  const form = (draft: string) => (
    <ShareParameterDialog
      open
      entries={getShareInputEntries(inputs)}
      values={buildInitialShareValues(inputs, { data: draft })}
      confirmLabel="Apply"
      onOpenChange={vi.fn()}
      onChange={vi.fn()}
      onUpload={vi.fn()}
      onSubmit={submit}
    />
  )
  try {
    const defaults = buildInitialShareValues(inputs)
    expect(buildShareInputsPayload(inputs, defaults).data.value).toEqual({
      id: 1,
    })
    for (const draft of ['{', '', 'true', 'null', '0', '"text"']) {
      await render(form(draft))
      const confirm = Array.from(
        document.querySelectorAll('dialog button'),
      ).find((b) => b.textContent === 'Apply') as HTMLButtonElement
      await act(async () => confirm.click())
      expect(document.activeElement).toBe(document.querySelector('textarea'))
      expect(document.querySelector('textarea')?.value).toBe(draft)
      expect(document.querySelector('[role="alert"]')?.textContent).toMatch(
        /JSON object or array/,
      )
      expect(submit).not.toHaveBeenCalled()
    }
    for (const value of [
      [],
      [{ name: 'test', custom: false }],
      { data: [1] },
    ]) {
      const draft = JSON.stringify(value)
      await render(form(draft))
      expect(document.querySelector('[role="alert"]')).toBeNull()
      const payload = buildShareInputsPayload(
        inputs,
        buildInitialShareValues(inputs, { data: draft }),
      )
      expect(payload.data.value).toEqual(value)
      expect(payload.optional.value).toEqual('')
    }
  } finally {
    await cleanup()
    native.restore()
  }
})

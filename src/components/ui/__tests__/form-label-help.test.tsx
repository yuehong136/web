import { act } from 'react'
import { useForm } from 'react-hook-form'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setProductLanguage } from '@/locales/i18n'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
} from '../form'
import { installFloatingDom } from './helpers/floating-dom'
import { byRole, createReactHarness, press } from './helpers/react-harness'

const { render, cleanup } = createReactHarness()
let restore: () => void
beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  restore = installFloatingDom()
  await setProductLanguage('en-US')
})
afterEach(async () => {
  await cleanup()
  restore()
  vi.unstubAllGlobals()
})

it('gives field help its own button and description without relabelling or toggling the checkbox', async () => {
  const submit = vi.fn()
  function Surface() {
    const form = useForm({ defaultValues: { uploads: false } })
    return (
      <Form {...form}>
        <form onSubmit={submit}>
          <FormField
            name="uploads"
            control={form.control}
            render={() => (
              <FormItem horizontal>
                <FormLabel horizontal tooltip="File types">
                  Enable uploads
                </FormLabel>
                <FormControl>
                  <input type="checkbox" />
                </FormControl>
                <FormDescription>Only this session</FormDescription>
              </FormItem>
            )}
          />
        </form>
      </Form>
    )
  }
  await render(<Surface />)
  const field = document.querySelector('input')!
  const label = document.querySelector('label')!
  const help = document.querySelector('button')!
  expect(label.control).toBe(field)
  expect(label.contains(help)).toBe(false)
  expect(label.textContent).toBe('Enable uploads')
  expect(help.type).toBe('button')
  expect(help.getAttribute('aria-label')).toBe('Field help')
  expect(
    document.getElementById(field.getAttribute('aria-describedby')!)
      ?.textContent,
  ).toBe('Only this session')
  await act(async () => help.click())
  await vi.waitFor(() => expect(byRole('tooltip')).toHaveLength(1))
  expect(byRole('tooltip')[0].textContent).toBe('File types')
  expect(help.getAttribute('aria-describedby')).toBe(byRole('tooltip')[0].id)
  await press('Escape', help)
  await vi.waitFor(() => expect(byRole('tooltip')).toHaveLength(0))
  expect(help.hasAttribute('aria-describedby')).toBe(false)
  expect(field.checked).toBe(false)
  expect(submit).not.toHaveBeenCalled()
  await act(async () => label.click())
  expect(field.checked).toBe(true)
})

import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { DynamicForm } from '@/components/dynamic-form'
import i18n, { changeLanguage } from '@/locales/i18n'
import { SaveBar } from '../detail/save-bar'
import { getScheduleFields } from '../detail/schedule-fields'
import { SyncActions } from '../detail/sync-actions'
import { DataSourceKey, DataSourceStatus, FormFieldType } from '../types'

let root: Root
let container: HTMLDivElement
const save = vi.fn()
const change = vi.fn()

function Harness({ state }: { state: DataSourceStatus }) {
  const [saved, setSaved] = useState<Record<string, unknown>>()
  const [dirty, setDirty] = useState(false)
  const [dock, setDock] = useState<HTMLElement | null>(null)
  const submit = async (values: Record<string, unknown>) => {
    if (await save(values)) setSaved(values)
  }
  return (
    <>
      <SyncActions
        status={state}
        held={dirty}
        heldReasonId="held"
        onChange={change}
      />
      <DynamicForm.Root
        id="config"
        fields={[
          {
            name: 'config.sync_deleted_files',
            label: 'Delete source files',
            type: FormFieldType.Checkbox,
          },
          ...getScheduleFields(DataSourceKey.WEBDAV, i18n.t),
        ]}
        defaultValues={{
          refresh_freq: 5,
          prune_freq: 17,
          timeout_secs: 30,
          config: { sync_deleted_files: false },
        }}
        onSubmit={submit}
      >
        <SaveBar
          formId="config"
          dock={dock}
          status={state}
          savedValues={saved}
          saving={false}
          onDirtyChange={setDirty}
        />
      </DynamicForm.Root>
      <div ref={setDock} />
    </>
  )
}

const button = (name: string) =>
  [...document.querySelectorAll<HTMLButtonElement>('button')].find(
    (element) =>
      element.textContent === name && !element.closest('[aria-hidden]'),
  )
const input = (name: string) =>
  container.querySelector<HTMLInputElement>(`input[name="${name}"]`)!
const type = async (element: HTMLInputElement, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(element, value)
    element.dispatchEvent(new Event('input', { bubbles: true }))
  })
const press = async (name: string) => act(async () => button(name)!.click())
const render = async (state = DataSourceStatus.SCHEDULED) => {
  const router = createMemoryRouter([
    { path: '/', element: <Harness state={state} /> },
  ])
  await act(async () =>
    root.render(<RouterProvider key={state} router={router} />),
  )
}

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  await changeLanguage('en-US')
  save.mockReset().mockResolvedValue(true)
  change.mockReset()
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

it('offers Save for a source that never ran, and only status actions while nothing is edited', async () => {
  await render(DataSourceStatus.PENDING)
  expect(button('Save')).toBeDefined()
  expect(button('Discard')).toBeUndefined()
  expect(button('Stop') ?? button('Sync now') ?? button('Resume')).toBe(
    undefined,
  )
  await press('Save')
  expect(save).toHaveBeenCalledTimes(1)

  await render(DataSourceStatus.SCHEDULED)
  expect(button('Save')).toBeUndefined()
  await press('Stop')
  expect(change).toHaveBeenLastCalledWith('stop')
  await press('Sync now')
  expect(change).toHaveBeenLastCalledWith('syncNow')

  await render(DataSourceStatus.PAUSED)
  expect(button('Sync now')).toBeUndefined()
  await press('Resume')
  expect(change).toHaveBeenLastCalledWith('resume')

  await render(DataSourceStatus.FAILED)
  await press('Try again')
  expect(change).toHaveBeenLastCalledWith('resume')
  expect(change).toHaveBeenCalledTimes(4)
})

it('asks before starting over a sync that is running, but stops it at once', async () => {
  await render(DataSourceStatus.RUNNING)
  await press('Start over')
  expect(change).not.toHaveBeenCalled()
  const dialog = document.querySelector('[role="alertdialog"]')!
  expect(dialog.textContent).toContain('already synced stay')
  await act(async () =>
    [...dialog.querySelectorAll('button')]
      .find((element) => element.textContent === 'Start over')!
      .click(),
  )
  expect(change).toHaveBeenLastCalledWith('syncNow', {
    onSettled: expect.any(Function),
  })
  await act(async () => change.mock.calls[0][1].onSettled())
  await press('Stop')
  expect(change).toHaveBeenLastCalledWith('stop')
})

it('holds every status action while there are unsaved changes', async () => {
  await render()
  await type(input('refresh_freq'), '7')
  for (const name of ['Stop', 'Sync now']) {
    expect(button(name)!.disabled).toBe(true)
    expect(button(name)!.getAttribute('aria-describedby')).toBe('held')
    await press(name)
  }
  expect(change).not.toHaveBeenCalled()

  await press('Discard')
  await act(async () =>
    [...document.querySelectorAll('[role="alertdialog"] button')]
      .find((element) => element.textContent === 'Discard')!
      .dispatchEvent(new MouseEvent('click', { bubbles: true })),
  )
  expect(input('refresh_freq').value).toBe('5')
  expect(button('Save')).toBeUndefined()
  expect(button('Stop')!.disabled).toBe(false)
  expect(save).not.toHaveBeenCalled()
})

it('retains dirty values on failure and resets them after a successful keyboard save', async () => {
  await render()
  await type(input('refresh_freq'), '7')
  save.mockResolvedValueOnce(false)
  await press('Save')
  expect(button('Save')).toBeDefined()
  expect(input('refresh_freq').value).toBe('7')
  await act(async () =>
    container
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })),
  )
  expect(save).toHaveBeenCalledTimes(2)
  expect(button('Save')).toBeUndefined()
  expect(button('Stop')!.disabled).toBe(false)
  expect(change).not.toHaveBeenCalled()
})

it('shows the prune interval only for the enabled boolean switch and validates whole-number intervals', async () => {
  await render()
  expect(input('prune_freq')).toBeNull()
  await act(async () =>
    container.querySelector<HTMLButtonElement>('[role="checkbox"]')!.click(),
  )
  expect(input('prune_freq')).toBeTruthy()
  await type(input('prune_freq'), '1.5')
  await press('Save')
  expect(save).not.toHaveBeenCalled()
  expect(input('prune_freq').getAttribute('aria-invalid')).toBe('true')
  await type(input('prune_freq'), '0')
  await press('Save')
  expect(save.mock.calls[0][0].prune_freq).toBe(0)
})

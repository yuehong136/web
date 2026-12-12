import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { useForm, type UseFormReturn } from 'react-hook-form'
import { expect, it, vi } from 'vitest'
import { Form } from '@/components/ui/form'
import { setProductLanguage } from '@/locales/i18n'
import { DynamicCategorize } from '../dynamic-categorize'
import type { CategorizeFormValues } from '../use-form-schema'

const graph = vi.hoisted(() => ({
  deleteEdgesBySourceAndSourceHandle: vi.fn(),
  updateNodeInternals: vi.fn(),
}))
vi.mock('../../../store', () => ({
  default: (select: (state: typeof graph) => unknown) => select(graph),
}))
vi.mock('@xyflow/react', () => ({
  useUpdateNodeInternals: () => graph.updateNodeInternals,
}))
vi.mock(
  '../../components',
  () => import('../../components/dynamic-string-form'),
)

it('keeps the stored category handles across folding, edits, removal and insertion', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  await setProductLanguage('en-US')
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  let form!: UseFormReturn<CategorizeFormValues>
  function Fixture() {
    form = useForm<CategorizeFormValues>({
      defaultValues: {
        items: [
          { name: 'Alpha', uuid: 'original-a' },
          { name: 'Beta', uuid: 'original-b' },
        ],
      },
    })
    return (
      <Form {...form}>
        <DynamicCategorize nodeId="test-node" />
      </Form>
    )
  }
  try {
    await act(async () => root.render(<Fixture />))
    const control = (name: string) =>
      host.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!
    const toggle = control('Beta')
    await act(async () => toggle.click())
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(form.getValues('items.1.uuid')).toBe('original-b')
    await act(async () => toggle.click())
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    const name = host.querySelector<HTMLInputElement>('[name="items.1.name"]')!
    await act(async () => {
      name.focus()
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )!.set!.call(name, ' Renamed ')
      name.dispatchEvent(new Event('input', { bubbles: true }))
      name.blur()
    })
    expect(control('Renamed')).toBe(toggle)
    await act(async () => {
      const remove = control('Delete Alpha')
      remove.focus()
      remove.click()
    })
    expect(document.activeElement).toBe(toggle)
    expect(
      graph.deleteEdgesBySourceAndSourceHandle,
    ).toHaveBeenCalledExactlyOnceWith('test-node', 'original-a')
    expect(form.getValues('items.0')).toMatchObject({
      name: 'Renamed',
      uuid: 'original-b',
    })
    const add = [...host.querySelectorAll('button')].find((button) =>
      button.textContent?.includes('Add Category'),
    )!
    await act(async () => add.click())
    expect(form.getValues('items.1.uuid')).toMatch(/^[\da-f-]{36}$/)
    expect(form.getValues('items.0.uuid')).toBe('original-b')
    expect(graph.updateNodeInternals).toHaveBeenCalledTimes(2)
  } finally {
    await act(async () => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  }
})

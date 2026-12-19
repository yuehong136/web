import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { useForm } from 'react-hook-form'
import { it, expect, vi } from 'vitest'
import { Form, FormField, FormItem } from '@/components/ui/form'
import {
  StructuredValue,
  constantDefault,
} from '../components/structured-value'
import { buildUpstreamNodeOutputOptions } from '../../hooks/use-build-options'
import type { RAGFlowNodeType } from '../../types'

it('makes enclosing Loop outputs available without exposing a sibling loop', () => {
  const nodes = [
    {
      id: 'one',
      data: {
        name: 'First',
        label: 'Loop',
        form: { outputs: { payload: { type: 'object' } } },
      },
    },
    {
      id: 'two',
      data: {
        name: 'Other',
        label: 'Loop',
        form: { outputs: { hidden: { type: 'object' } } },
      },
    },
    {
      id: 'assign',
      parentId: 'one',
      data: { name: 'Set', label: 'VariableAssigner', form: {} },
    },
  ] as unknown as RAGFlowNodeType[]
  const groups = buildUpstreamNodeOutputOptions({
    nodes,
    edges: [],
    nodeId: 'assign',
  })
  expect(groups.map((group) => group.value)).toEqual(['one'])
  expect(groups[0].options[0]).toMatchObject({
    value: 'one@payload',
    type: 'object',
  })
  expect(
    ['boolean', 'number', 'object', 'array<object>', 'string'].map(
      constantDefault,
    ),
  ).toEqual([false, 0, {}, [], ''])
})

it.each([false, true])(
  'keeps a typed JSON draft and rejects malformed or incorrectly shaped values (array=%s)',
  async (array) => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    const values: unknown[] = []
    const original = { nested: { active: false, count: 0, label: '' } }
    function Editor() {
      const form = useForm({
        defaultValues: { value: array ? [original] : original },
      })
      return (
        <Form {...form}>
          <FormField
            control={form.control}
            name="value"
            render={({ field }) => (
              <FormItem>
                <StructuredValue
                  {...field}
                  array={array}
                  onChange={(val) => {
                    values.push(val)
                    field.onChange(val)
                  }}
                />
              </FormItem>
            )}
          />
        </Form>
      )
    }
    const host = document.createElement('div')
    document.body.append(host)
    const root = createRoot(host)
    try {
      await act(async () => root.render(<Editor />))
      const text = host.querySelector('textarea')!
      expect(JSON.parse(text.value)).toEqual(array ? [original] : original)
      const fill = async (value: string) =>
        act(async () => {
          Object.getOwnPropertyDescriptor(
            HTMLTextAreaElement.prototype,
            'value',
          )!.set!.call(text, value)
          text.dispatchEvent(new Event('input', { bubbles: true }))
        })
      await fill('{')
      expect(host.querySelector('[role=alert]')).not.toBeNull()
      await fill(array ? '{}' : '[]')
      expect(values).toEqual([])
      const changed = array
        ? [false, 0, '']
        : { count: 0, active: false, label: '' }
      await fill(JSON.stringify(changed))
      expect(host.querySelector('[role=alert]')).toBeNull()
      expect(values).toEqual([changed])
    } finally {
      await act(async () => root.unmount())
      host.remove()
      vi.unstubAllGlobals()
    }
  },
)

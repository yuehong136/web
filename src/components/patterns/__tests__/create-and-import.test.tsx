import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { stubNativeDialog } from '@/components/ui/__tests__/native-dialog'
import { Input } from '@/components/ui/input'
import { useSuggestedName } from '@/hooks/use-suggested-name'
import { changeLanguage } from '@/locales/i18n'
import { CreateDialog, type CreateDialogProps } from '../create-dialog'
import { FileDropField, type FileDropFieldProps } from '../file-drop-field'
import { TypeCards } from '../type-cards'

let root: Root
let host: HTMLDivElement
let nativeDialog: ReturnType<typeof stubNativeDialog>
const settle = (ms = 20) =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms))
  })
const get = <T extends HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!
const problem = () => document.querySelector('[role=alert]')?.textContent
const file = (name: string, content = 'x', path?: string) => {
  const result = new File([content], name)
  if (path) Object.defineProperty(result, 'path', { value: path })
  return result
}
/** jsdom has no DragEvent: what matters is the file list it carries. */
class FakeDragEvent extends Event {
  dataTransfer: unknown
  constructor(type: string, init: EventInit & { dataTransfer?: unknown }) {
    super(type, init)
    this.dataTransfer = init.dataTransfer
  }
}
async function drop(target: Element, ...files: File[]) {
  await act(async () => {
    target.dispatchEvent(
      new FakeDragEvent('drop', {
        bubbles: true,
        cancelable: true,
        dataTransfer: {
          types: ['Files'],
          files,
          items: files.map((item) => ({
            kind: 'file',
            type: item.type,
            getAsFile: () => item,
          })),
        },
      }),
    )
  })
  await settle()
}

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal('DragEvent', FakeDragEvent)
  nativeDialog = stubNativeDialog()
  await changeLanguage('en-US')
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  nativeDialog.restore()
  vi.unstubAllGlobals()
})

describe('FileDropField', () => {
  const changed = vi.fn()
  function Field(props: Partial<FileDropFieldProps>) {
    const [files, setFiles] = useState<File[]>([])
    return (
      <>
        <h2>Elsewhere in the dialog</h2>
        <FileDropField
          label="Agent file"
          files={files}
          onChange={(next) => {
            changed(next)
            setFiles(next)
          }}
          accept={{ 'application/json': ['.json'] }}
          maxSize={20}
          description="An exported agent"
          {...props}
        />
      </>
    )
  }
  const render = async (props?: Partial<FileDropFieldProps>) => {
    changed.mockClear()
    await act(async () => root.render(<Field {...props} />))
  }

  it('takes a file dropped anywhere, once, and shows its name and size', async () => {
    await render()
    await drop(get('h2'), file('agent.json', '{"a":1}'))
    expect(changed).toHaveBeenCalledOnce()
    expect(host.textContent).toContain('agent.json')
    expect(host.textContent).toContain('7 Bytes')
    await drop(get('[data-slot="dropzone"]'), file('other.json'))
    expect(changed).toHaveBeenCalledTimes(2)
    expect(host.textContent).toContain('other.json')
    expect(host.textContent).not.toContain('agent.json')
  })

  it.each([
    ['another type', [file('agent.pdf')], 'Choose a JSON file.'],
    [
      'too large',
      [file('big.json', 'x'.repeat(21))],
      '“big.json” is too large',
    ],
    ['empty', [file('none.json', '')], 'This file is empty.'],
    ['several', [file('a.json'), file('b.json')], 'One file at a time'],
  ])('says in place why it refuses a file: %s', async (_, files, text) => {
    await render()
    await drop(get('h2'), file('agent.json'))
    await drop(get('h2'), ...files)
    expect(problem()).toContain(text)
    // The one that was there before stays, and is as good as it was.
    expect(get('[role=group]').dataset.invalid).toBe('false')
    expect(host.textContent).toContain('agent.json')
    expect(changed).toHaveBeenCalledOnce()
    await drop(get('h2'), file('agent.json'))
    expect(problem()).toBeUndefined()
  })

  it('takes one whole folder and passes its paths on', async () => {
    const check = vi.fn(() => undefined)
    await render({ folder: true, accept: undefined, check })
    await drop(get('h2'), file('SKILL.md'))
    expect(problem()).toContain('Drop a folder here')
    await drop(
      get('h2'),
      file('SKILL.md', 'x', './one/SKILL.md'),
      file('SKILL.md', 'x', './two/SKILL.md'),
    )
    expect(problem()).toContain('One folder at a time')
    expect(check).not.toHaveBeenCalled()
    await drop(
      get('h2'),
      file('SKILL.md', 'x', './one/SKILL.md'),
      file('a.md', 'x', './one/templates/a.md'),
    )
    expect(problem()).toBeUndefined()
    expect(
      changed.mock.lastCall![0].map((item: File) => item.webkitRelativePath),
    ).toEqual(['one/SKILL.md', 'one/templates/a.md'])
    expect(host.textContent).toContain('2 files')
  })
})

describe('CreateDialog', () => {
  const submitted = vi.fn()
  const closed = vi.fn()
  function Form(props: Partial<CreateDialogProps>) {
    const { name, setName, suggest } = useSuggestedName()
    const [kind, setKind] = useState('agent')
    const [tried, setTried] = useState(false)
    return (
      <CreateDialog
        title="New"
        submitLabel="Create"
        onClose={closed}
        onSubmit={() => {
          setTried(true)
          submitted({ name, kind })
        }}
        {...props}
      >
        <TypeCards
          label="Type"
          value={kind}
          onChange={setKind}
          cards={['agent', 'pipeline'].map((value) => ({
            value,
            label: value,
            description: `About ${value}`,
            icon: null,
            tone: '',
          }))}
        />
        <Input
          id="name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={tried && !name ? 'Enter a name' : undefined}
        />
        <button type="button" onClick={() => suggest('from-file')} />
        <button type="button" onClick={() => suggest('from-another')} />
        {props.children}
      </CreateDialog>
    )
  }
  const render = (props?: Partial<CreateDialogProps>) =>
    act(async () => root.render(<Form {...props} />))
  const submit = () =>
    act(async () => get<HTMLFormElement>('form').requestSubmit())
  const type = (value: string) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )!.set!.call(get('#name'), value)
      get('#name').dispatchEvent(new Event('input', { bubbles: true }))
    })
  beforeEach(() => {
    submitted.mockClear()
    closed.mockClear()
  })

  it('submits as a form and puts the focus on the first problem', async () => {
    await render()
    const radios = document.querySelectorAll<HTMLInputElement>(
      '[role=radiogroup] input[type=radio], fieldset input[type=radio]',
    )
    expect(radios).toHaveLength(2)
    await act(async () => radios[1].click())
    await submit()
    expect(document.activeElement).toBe(get('#name'))
    await type('Desk')
    await submit()
    expect(submitted).toHaveBeenLastCalledWith({
      name: 'Desk',
      kind: 'pipeline',
    })
  })

  it('puts the focus on a failure no field is to blame for', async () => {
    await render()
    await type('Desk')
    await submit()
    await render({ pending: true })
    await render({ error: 'It did not work' })
    expect(document.activeElement).toBe(get('[data-slot="create-error"]'))
  })

  it('leads to what replaces a file that is no good, not to what removes it', async () => {
    await render({
      children: (
        <FileDropField
          label="Agent file"
          files={[file('agent.json')]}
          onChange={vi.fn()}
          maxSize={20}
          description="An exported agent"
          error="Not an agent"
        />
      ),
    })
    await type('Desk')
    await submit()
    expect(document.activeElement!.textContent).toContain('Replace file')
  })

  it('cannot be left or sent twice while it is at work', async () => {
    await render({ pending: true })
    await submit()
    expect(submitted).not.toHaveBeenCalled()
    await act(async () =>
      get('dialog').dispatchEvent(new Event('cancel', { cancelable: true })),
    )
    expect(closed).not.toHaveBeenCalled()
  })

  it('names after the file until somebody types a name', async () => {
    await render()
    const [first, second] = [
      ...document.querySelectorAll<HTMLButtonElement>('fieldset > button'),
    ]
    await act(async () => first.click())
    expect(get<HTMLInputElement>('#name').value).toBe('from-file')
    await act(async () => second.click())
    expect(get<HTMLInputElement>('#name').value).toBe('from-another')
    await type('My own')
    await act(async () => first.click())
    expect(get<HTMLInputElement>('#name').value).toBe('My own')
  })

  it('leaves out the name of a file that was replaced while it was read', async () => {
    let read: (name: string) => void = () => {}
    function Field() {
      const { name, suggest } = useSuggestedName()
      return (
        <>
          <output>{name}</output>
          <button
            type="button"
            onClick={() => suggest(new Promise((resolve) => (read = resolve)))}
          />
          <button type="button" onClick={() => suggest(Promise.resolve('b'))} />
        </>
      )
    }
    await act(async () => root.render(<Field />))
    const [slow, quick] = document.querySelectorAll('button')
    await act(async () => slow.click())
    await act(async () => quick.click())
    await act(async () => read('a'))
    expect(get('output').textContent).toBe('b')
  })
})

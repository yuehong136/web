import { act, useState } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  createReactHarness,
  byRole,
  press,
} from '@/components/ui/__tests__/helpers/react-harness'
import { installFloatingDom } from '@/components/ui/__tests__/helpers/floating-dom'
import { Button } from '@/components/ui/button'
import { setProductLanguage } from '@/locales/i18n'
import { DEFAULT_SEARCH_CONFIG } from '../../../constants'
import { SearchSettingsDrawer } from '../search-settings-drawer'
import type { SearchSettingsFieldsProps } from '../SearchSettingsSheet'

const editor = vi.hoisted(() => ({
  load: vi.fn(),
  resume: () => {},
}))
vi.mock('../SearchSettingsSheet', async () => {
  editor.load()
  await new Promise<void>((resolve) => {
    editor.resume = resolve
  })
  return {
    default: ({ name, config }: SearchSettingsFieldsProps) => (
      <output data-fields>
        {name} {config.kb_ids.join(',')}
      </output>
    ),
  }
})

const { render, cleanup } = createReactHarness()
let restoreDom: () => void
beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  restoreDom = installFloatingDom()
  await setProductLanguage('en-US')
})
afterEach(async () => {
  editor.resume()
  await cleanup()
  restoreDom()
  vi.unstubAllGlobals()
})

function Surface({ name }: { name: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button onClick={() => setOpen(true)}>Open</Button>
      <SearchSettingsDrawer
        open={open}
        onOpenChange={setOpen}
        name={name}
        knowledgeBases={[]}
        config={{ ...DEFAULT_SEARCH_CONFIG, kb_ids: ['library'] }}
        isDirty
        isSaving={false}
        onConfigChange={vi.fn()}
        onBasicInfoChange={vi.fn()}
        onSave={vi.fn()}
      />
    </>
  )
}

it('loads form code only inside the active sheet, keeping the close target and current draft through a delayed import', async () => {
  await render(<Surface name="Initial" />)
  expect(editor.load).not.toHaveBeenCalled()
  const opener = document.querySelector('button')!
  await act(async () => {
    opener.focus()
    opener.click()
  })
  await vi.waitFor(() => expect(editor.load).toHaveBeenCalledTimes(1))
  const [sheet] = byRole('dialog')
  expect(sheet.textContent).toContain('Loading...')
  await render(<Surface name="Edited" />)
  await act(async () => {
    editor.resume()
    await vi.dynamicImportSettled()
  })
  expect(byRole('dialog')[0]).toBe(sheet)
  expect(sheet.querySelector('[data-fields]')?.textContent).toBe(
    'Edited library',
  )
  await render(<Surface name="External update" />)
  expect(sheet.querySelector('[data-fields]')?.textContent).toBe(
    'External update library',
  )
  await press('Escape', sheet)
  await vi.waitFor(() => expect(byRole('dialog')).toHaveLength(0))
  await vi.waitFor(() => expect(document.activeElement).toBe(opener))
})

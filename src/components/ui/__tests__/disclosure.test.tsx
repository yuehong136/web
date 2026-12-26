import { act } from 'react'
import { afterEach, beforeEach, expect, it } from 'vitest'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '../accordion'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '../collapsible'
import { CollapsibleSection } from '../collapsible-section'
import { disclosurePanelClass } from '../disclosure-motion'
import { createReactHarness } from './helpers/react-harness'

const { render, cleanup } = createReactHarness()

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
})
afterEach(cleanup)

const shared = disclosurePanelClass.split(' ')

it.each([
  {
    name: 'Collapsible',
    ui: (
      <Collapsible>
        <CollapsibleTrigger>More</CollapsibleTrigger>
        <CollapsibleContent className="p-space-md">
          <p>Body</p>
        </CollapsibleContent>
      </Collapsible>
    ),
  },
  {
    name: 'CollapsibleSection',
    ui: (
      <CollapsibleSection title="More">
        <p>Body</p>
      </CollapsibleSection>
    ),
  },
  {
    name: 'Accordion',
    ui: (
      <Accordion type="single" collapsible>
        <AccordionItem value="more">
          <AccordionTrigger>More</AccordionTrigger>
          <AccordionContent>
            <p>Body</p>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    ),
  },
])('$name folds with the shared height motion', async ({ ui }) => {
  await render(ui)
  const trigger = document.querySelector('button')!
  await act(async () => trigger.click())

  const body = document.querySelector('p')!
  const panel = document.getElementById(trigger.getAttribute('aria-controls')!)!
  expect(panel.contains(body)).toBe(true)
  expect([...panel.classList]).toEqual(expect.arrayContaining(shared))
  // Padding on the animated element would keep it from closing to nothing.
  expect(panel.className).not.toMatch(/(^|\s)p[xytb]?-/)

  await act(async () => trigger.click())
  expect(trigger.getAttribute('aria-expanded')).toBe('false')
  expect(document.querySelector('p')?.isConnected ?? false).toBe(false)
})

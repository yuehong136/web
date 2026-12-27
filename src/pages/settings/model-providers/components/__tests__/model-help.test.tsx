import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import i18n from '@/locales/i18n'
import { ModelHelp, MODEL_SETUP_GUIDE } from '../model-help'

const url = MODEL_SETUP_GUIDE

it('links approved model references without consuming punctuation or firing the parent action', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const container = document.createElement('div')
  const root = createRoot(container)
  const clicked = vi.fn()
  const parent = document.createElement('div')
  parent.append(container)
  parent.addEventListener('click', clicked)
  const label = i18n.t('settings.models.defaultsGuide')
  const message = `Guide: ${url}, ${url}. 帮助（${url}），参见：${url}。`
  try {
    await act(async () => root.render(<ModelHelp>{message}</ModelHelp>))
    expect(container.textContent).toBe(message.replaceAll(url, label))
    const links = container.querySelectorAll('a')
    expect(links.length).toBe(4)
    for (const link of links) {
      expect(link.href).toBe(url)
      expect(link.target).toBe('_blank')
      expect(link.relList.contains('noopener')).toBe(true)
      expect(link.relList.contains('noreferrer')).toBe(true)
      link.addEventListener('click', (event) => event.preventDefault())
      link.click()
    }
    expect(clicked).not.toHaveBeenCalled()
  } finally {
    await act(async () => root.unmount())
  }
})

it('never makes user URLs, protocols or lookalike destinations actionable', () => {
  for (const text of [
    'plain text',
    `javascript:${url}`,
    `${url}?instance=private`,
    `${url}#data`,
    `${url}/example`,
    'https://ragflow.io.example.org/docs/llm_api_key_setup',
    'http://ragflow.io/docs/llm_api_key_setup',
  ])
    expect(renderToStaticMarkup(<ModelHelp>{text}</ModelHelp>)).toBe(text)
})

it('retains existing markup verbatim', () => {
  const content = <a href="/models">{url}</a>
  expect(renderToStaticMarkup(<ModelHelp>{content}</ModelHelp>)).toBe(
    renderToStaticMarkup(content),
  )
})

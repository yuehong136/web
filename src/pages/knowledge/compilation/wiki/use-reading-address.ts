import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'

const VIEWS = [
  'wiki',
  'graph',
  'skills',
  'navigation',
  'structure',
  'setup',
] as const
export type CompilationView = (typeof VIEWS)[number]

/**
 * What is being read lives in the address, so a page can be shared, reloaded
 * and returned to. Links keep the other parameters: `method` opens a dialog.
 */
export function useReadingAddress() {
  const [params] = useSearchParams()
  return useMemo(() => readAddress(params), [params])
}

function readAddress(params: URLSearchParams) {
  const view = VIEWS.find((name) => name === params.get('view')) ?? 'wiki'
  const to = (change: {
    view?: CompilationView
    page?: string
    skill?: string
  }) => {
    const next = new URLSearchParams(params)
    for (const [name, value] of Object.entries(change))
      if (value && value !== VIEWS[0]) next.set(name, value)
      else next.delete(name)
    return { search: next.size ? `?${next}` : '' }
  }
  return { view, page: params.get('page'), skill: params.get('skill'), to }
}
export type ReadingAddress = ReturnType<typeof useReadingAddress>

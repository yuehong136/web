import type { Location } from 'react-router-dom'

export function switchStage(search: string, open: boolean) {
  const params = new URLSearchParams(search)
  if (open) params.set('stage', '3d')
  else params.delete('stage')
  return params.size ? '?' + params.toString() : ''
}
export function stageChanged(from: Location, to: Location) {
  if (from.pathname !== to.pathname || from.hash !== to.hash) return false
  const left = new URLSearchParams(from.search)
  if (left.has('mission') || left.has('render') || left.has('team'))
    return false
  return (
    (left.has('stage') ? left.get('stage') === '3d' : true) &&
    switchStage(from.search, !left.has('stage')) === to.search
  )
}

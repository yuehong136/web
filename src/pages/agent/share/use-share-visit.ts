import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { parseAgentShareAccess } from './access'

export function useShareVisit() {
  const [params] = useSearchParams()
  const access = useMemo(() => parseAgentShareAccess(params), [params])
  const { agentId, betaToken, userId, release, data } = access
  const scope = JSON.stringify([agentId, betaToken, userId, release, data])
  const [current, setCurrent] = useState({ scope, visit: 0 })
  // Remount drafts, attachments and queries together, without a credential in
  // the React key. Changing the theme or language keeps the current draft.
  if (scope !== current.scope) {
    setCurrent({ scope, visit: current.visit + 1 })
  }
  return { access, visit: current.visit }
}

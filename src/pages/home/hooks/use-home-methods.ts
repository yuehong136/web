import { createContext, useState } from 'react'
import type { Choice } from '@/components/skill-use/model'
import type { MethodTarget } from '@/components/skill-use/method-picker'
import { useHomeDraft } from './use-home-drafts'

const none: Choice[] = []
type Panel =
  | { kind: 'pick'; initial?: MethodTarget }
  | { kind: 'review'; model: string; goal: string; choices: Choice[] }
  | { kind: 'project'; goal: string; choices: Choice[] }
type Inputs = {
  identity: string
  draftKey: string
  goal: string
  model: string
  blocked: boolean
}
export function useHomeMethods({
  identity,
  draftKey,
  goal,
  model,
  blocked,
}: Inputs) {
  const {
    draft: choices,
    setDraft: select,
    clearDraft,
  } = useHomeDraft(identity, draftKey, 'methods', none)
  const scope = identity + '/' + draftKey
  const [panel, open] = useState<(Panel & { scope: string }) | null>(null)
  if (panel && panel.scope !== scope) open(null)
  const show = (p: Panel) => open({ ...p, scope })
  const close = () => open(null)
  return {
    choices,
    select,
    panel: panel?.scope === scope ? panel : null,
    blocked,
    scope,
    model,
    goal,
    open: show,
    close,
    clear: () => {
      clearDraft(draftKey, choices)
      close()
    },
    review: () => show({ kind: 'review', model, goal, choices }),
    project: (selection: Choice[], text: string) =>
      show({ kind: 'project', choices: selection, goal: text }),
  }
}
export type MethodSession = ReturnType<typeof useHomeMethods>
export const HomeMethodsContext = createContext<MethodSession | null>(null)

import { useInfiniteQuery } from '@tanstack/react-query'
import { director } from '@/api/creative-director'
import {
  working,
  type PlanOffer,
  type BatchOffer,
  type ProjectBrief,
  type Mission,
  type MissionScope,
  type Decision,
} from '@/api/creative-missions'
import type { Choices, Decisions } from './director-model'
import { useSession } from './session'

type Review =
  | { kind: 'plan'; offer: PlanOffer; brief: ProjectBrief; request: string }
  | {
      kind: 'batch'
      offer: BatchOffer
      steps: Decision[]
      plan: Mission
      request: string
    }
  | {
      kind: 'resume'
      offer: NonNullable<Mission['remaining']>
      mission: Mission
      request: string
    }
export type Examination = {
  reframe?: string[]
  targets: string[]
  goal: string
  model: string | null | undefined
  looks: boolean
}
export type View = {
  scope: MissionScope
  model?: string | null
  goal: string
  id: string | null
  focus: string
  selectionRequest: number
  grid: boolean
  compare: 'before' | 'after' | 'split'
  review: Review | null
  edits: Decisions
  choices: Choices
  history: boolean
  large: boolean
  captions: Record<string, number>
  parked: Decisions
  back: {
    id: string
    focus: string
    edits: Decisions
    parked: Decisions
    captions: Record<string, number>
  } | null
  alternate: {
    scope: MissionScope
    goal: string
    model?: string | null
    focus: string
    back: View['back']
  } | null
  exam: Examination | null
  cited: number | null
  remix: boolean
  screen: boolean
  reveal: boolean
}
export const empty = {
  alternate: null,
  exam: null,
  cited: null,
  remix: false,
  screen: false,
  review: null,
  edits: {},
  parked: {},
  choices: {},
  captions: {},
  history: false,
  large: false,
  back: null,
}
export const base = (owner: string, pid: string) =>
  ['creative', owner, 'missions', pid] as const
export const log = (owner: string, pid: string, bid: string) =>
  [...base(owner, pid), 'history', bid] as const
export function useMissionHistory() {
  const { owner, pid, data } = useSession()
  const bid = data.revision.branch_id
  return useInfiniteQuery({
    queryKey: log(owner, pid, bid),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      director.history(pid, bid, pageParam, signal),
    getNextPageParam: (page) => page.next,
    retry: false,
    gcTime: 0,
    refetchInterval: (q) =>
      q.state.data?.pages[0]?.items.some(working) ? 3500 : false,
    refetchOnWindowFocus: 'always',
  })
}

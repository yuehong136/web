import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Clapperboard, ShieldCheck } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '@/stores/auth'
import { renders, type RenderTool } from '@/api/creative-renders'
import { ensureLocaleLoaded, getCurrentLanguage } from '@/locales/i18n'
import { useSkillText } from '@/components/skill-use/model'
import { HeaderActionButton } from '@/components/patterns/header-action-row'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogHeader,
  DialogDescription,
  DialogTitle,
  DialogContent,
} from '@/components/ui/dialog'
import { useText } from '@/pages/creative/common'
import { ProjectChoices } from '@/pages/creative/project-choices'
import { projectLink } from '@/pages/creative/recent'
import { useIsPhone } from '@/hooks/use-media-query'
import { SkillNotice } from './skill-reader'
import './render-entry.css'

interface RenderTarget {
  /** Only the version in use may be rendered. */
  active: boolean
  pin: RenderTool['pin']
}

/** Whether this version may render, asked once for every place that shows it. */
function useRenderAvailability({ active, pin }: RenderTarget, open = false) {
  const owner = useAuthStore((s) =>
    [s.tenant?.id ?? s.user?.tenant_id, s.user?.id].join('/'),
  )
  const locale = getCurrentLanguage()
  const words = useQuery({
    queryKey: ['trial-locale', locale],
    queryFn: async () => {
      await ensureLocaleLoaded(locale, ['creative'])
      return true
    },
    staleTime: Infinity,
  })
  const result = useQuery({
    queryKey: ['creative', owner, 'render-availability', pin],
    enabled: active,
    queryFn: ({ signal }) => renders.availability(pin, signal),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: 'always',
    refetchInterval: open ? 15000 : false,
  })
  const state = !active
    ? 'inactive'
    : result.isError
      ? 'failed'
      : result.data?.state
  return { owner, words, result, state }
}

const STATUS = {
  inactive: 'xrInactive',
  failed: 'xrUnknown',
  offline: 'render_offline',
  off: 'skill_render_disabled',
} as const

function CheckAgain({ result }: ReturnType<typeof useRenderAvailability>) {
  const tx = useText()
  return (
    <Button
      size="sm"
      variant="outline"
      disabled={result.isFetching}
      onClick={() => void result.refetch()}
    >
      {tx('xrAgain')}
    </Button>
  )
}

/** Says so when a version that could render cannot be checked or reached. */
export function RenderNotice(target: RenderTarget) {
  const tx = useText()
  const check = useRenderAvailability(target)
  const { state, words } = check
  if (!words.data || (state !== 'failed' && state !== 'offline')) return null
  return (
    <SkillNotice action={<CheckAgain {...check} />}>
      {tx(STATUS[state])}
    </SkillNotice>
  )
}

/** What the check found, for the details of the skill. */
export function RenderStatus(target: RenderTarget) {
  const tx = useText()
  const labels = useSkillText()
  const check = useRenderAvailability(target)
  const { result, state, words } = check
  if (words.isError) return <output>{labels('failed')}</output>
  if (!words.data || (target.active && result.isPending))
    return <output>{labels('busy')}</output>
  if (state === 'available' && result.data?.state === 'available')
    return (
      <>
        <p>
          <ToolSummary tool={result.data.tool} />
        </p>
        <p className="text-fg-muted">{tx('xrPrivacy')}</p>
      </>
    )
  const known = state && state in STATUS ? (state as keyof typeof STATUS) : null
  return (
    <>
      <output>{tx(known ? STATUS[known] : 'xrReadOnly')}</output>
      {target.active && <CheckAgain {...check} />}
    </>
  )
}

function ToolSummary({ tool }: { tool: RenderTool }) {
  const tx = useText()
  const movie = tool.profile === 'remotion'
  return (
    <>
      {tx(movie ? 'xrOrrery' : 'xrRegistration')} ·{' '}
      {tx(movie ? 'xrMovie' : 'xrImage', {
        width: tool.output.width,
        height: tool.output.height,
      })}
    </>
  )
}

/** Tries the skill on a board, where this version may render. */
export function RenderAction(target: RenderTarget) {
  const tx = useText()
  const phone = useIsPhone()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const { owner, words, result, state } = useRenderAvailability(target, open)
  const { pin } = target
  // If access changes while choosing a project, do not silently reopen on reconnect.
  if (open && state !== 'available') setOpen(false)
  if (
    !words.data ||
    state !== 'available' ||
    result.data?.state !== 'available'
  )
    return null
  const { tool } = result.data
  return (
    <>
      <HeaderActionButton
        phone={phone}
        action={{
          key: 'render',
          label: tx('xrChooseBoard'),
          icon: <Clapperboard aria-hidden="true" />,
          onSelect: () => setOpen(true),
        }}
      />
      {open && (
        <Dialog open onOpenChange={setOpen}>
          <DialogContent modal size="lg" className="mu-quick">
            <DialogHeader>
              <DialogTitle>{tx('xrChooseBoard')}</DialogTitle>
              <DialogDescription>{tx('xrChooseHint')}</DialogDescription>
            </DialogHeader>
            <ProjectChoices
              owner={owner}
              scope="board"
              select={({ pid, bid }) => {
                setOpen(false)
                void navigate(
                  projectLink(pid, bid) + '&render=' + pin.version_id,
                )
              }}
            >
              <div className="si-render">
                <ShieldCheck aria-hidden />
                <div>
                  <strong>
                    <ToolSummary tool={tool} />
                  </strong>
                  <p dir="auto">
                    {tool.name} · {pin.version} ·{' '}
                    <code>{pin.digest.slice(0, 12)}</code>
                  </p>
                </div>
              </div>
            </ProjectChoices>
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}

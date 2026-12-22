import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Clapperboard, FileImage, ImagePlay, ShieldCheck } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '@/stores/auth'
import { renders, type RenderTool } from '@/api/creative-renders'
import { ensureLocaleLoaded, getCurrentLanguage } from '@/locales/i18n'
import { useSkillText } from '@/components/skill-use/model'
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
import './render-entry.css'

export function RenderEntry({
  active,
  pin,
}: {
  active: boolean
  pin: RenderTool['pin']
}) {
  const tx = useText()
  const labels = useSkillText()
  const navigate = useNavigate()
  const owner = useAuthStore((s) =>
    [s.tenant?.id ?? s.user?.tenant_id, s.user?.id].join('/'),
  )
  const [open, setOpen] = useState(false)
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
  if (words.isError) return <output>{labels('failed')}</output>
  if (!words.data || (active && result.isPending))
    return <output>{labels('busy')}</output>
  const state = !active
    ? 'inactive'
    : result.isError
      ? 'failed'
      : result.data?.state
  // If access changes while choosing a project, do not silently reopen on reconnect.
  if (open && state !== 'available') setOpen(false)
  const status =
    state === 'inactive'
      ? 'xrInactive'
      : state === 'failed'
        ? 'xrUnknown'
        : state === 'offline'
          ? 'render_offline'
          : state === 'off'
            ? 'skill_render_disabled'
            : 'xrReadOnly'
  if (state !== 'available' || result.data?.state !== 'available')
    return (
      <div className="si-render">
        <output>{tx(status)}</output>
        {active && (
          <Button
            size="sm"
            variant="outline"
            disabled={result.isFetching}
            onClick={() => void result.refetch()}
          >
            {tx('xrAgain')}
          </Button>
        )}
      </div>
    )
  const item = result.data.tool
  const movie = item.profile === 'remotion'
  const Icon = movie ? ImagePlay : FileImage
  const label = tx(movie ? 'xrOrrery' : 'xrRegistration')
  const summary = tx(movie ? 'xrMovie' : 'xrImage', {
    width: item.output.width,
    height: item.output.height,
  })
  return (
    <div className="si-render" data-ready>
      <Icon aria-hidden />
      <div>
        <strong>
          {label} · {summary}
        </strong>
        <p>{tx('xrPrivacy')}</p>
      </div>
      <Button size="sm" onClick={() => setOpen(true)}>
        <Clapperboard aria-hidden />
        {tx('xrChooseBoard')}
      </Button>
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
              <div className="si-render" data-ready>
                <ShieldCheck aria-hidden />
                <div>
                  <strong>
                    {label} · {summary}
                  </strong>
                  <p dir="auto">
                    {item.name} · {pin.version} ·{' '}
                    <code>{pin.digest.slice(0, 12)}</code>
                  </p>
                </div>
              </div>
            </ProjectChoices>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}

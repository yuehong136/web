import { SKILL_DIGEST } from '@/api/skill-identifiers'
import { exactBytes } from '@/components/skill-use/format'
import { useEffect, useRef, useState } from 'react'
import { useQuery, useMutation } from '@tanstack/react-query'
import { ArrowDownToLine, Check, FileArchive, ShieldCheck } from 'lucide-react'
import {
  experience,
  type GuideLanguage,
  type SkillGuide,
} from '@/api/creative-experience'
import type { SkillCard } from '@/api/creative-recipes'
import { Textarea } from '@/components/ui/textarea'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { getCurrentLanguage } from '@/locales/i18n'
import { useText, Problem } from './common'
import { useSession } from './session'
import { skillKeys } from './use-skills'
import { FramePreview, type PreviewValues } from './skill-kit-frames'
import { download } from './download'

const paths = {
  instructions: 'SKILL.md',
  reference: 'references/cairvo-skill.json',
  frame_map: 'references/frame-map.json',
  host_policy: 'agents/openai.yaml',
}
type FileKey = keyof typeof paths

function defaultLanguage(): GuideLanguage {
  const lang = getCurrentLanguage()
  return lang.startsWith('zh') ? 'zh' : lang.startsWith('ko') ? 'ko' : 'en'
}

type Choice = { card: SkillCard; initial: number }
function Contents({
  data,
  file,
  card,
  trial,
}: {
  card: SkillCard
  data: SkillGuide
  file: FileKey
  trial: PreviewValues
}) {
  const tx = useText()
  const recipe = card.package.recipe
  const raw = (
    <div className="xp-files">
      <code dir="ltr">
        {data.name}/{paths[file]}
      </code>
      <Textarea
        key={file}
        variant="chat"
        readOnly
        aria-label={paths[file]}
        dir="auto"
        spellCheck={false}
        value={data[file] ?? ''}
      />
    </div>
  )
  return (
    <>
      {file === 'frame_map' && recipe.tool === 'camera/1' ? (
        <>
          <div className="xp-map-panel">
            <div className="xp-map-foot">
              <strong>{tx('xpPoints', { n: recipe.points.length })}</strong>
              <span>{tx('xpExact')}</span>
            </div>
            <FramePreview recipe={recipe} {...trial} />
          </div>
          <details className="xp-digest">
            <summary>{tx('xpMapRows')}</summary>
            {raw}
          </details>
        </>
      ) : (
        raw
      )}
      <p className="xp-manual">
        <ShieldCheck aria-hidden />
        {tx('xpManual')}
      </p>
      <details className="xp-digest">
        <summary>
          {tx('xpKitHash')} · {SKILL_DIGEST} · {exactBytes(data.bytes)}
        </summary>
        <code dir="ltr">{data.sha256}</code>
      </details>
    </>
  )
}

function Bundle({ card, initial, close }: Choice & { close: () => void }) {
  const tx = useText()
  const { owner } = useSession()
  const [language, setLanguage] = useState<GuideLanguage>(defaultLanguage)
  const [value, change] = useState(
    String(initial >= 2 && initial <= 288 ? initial : 72),
  )
  const [selected, select] = useState<number>()
  const camera = card.package.recipe.tool === 'camera/1'
  const [file, pick] = useState<FileKey>(camera ? 'frame_map' : 'instructions')
  const preview = useQuery({
    queryKey: [
      ...skillKeys.root(owner),
      'kit',
      card.series_id,
      card.id,
      language,
    ],
    queryFn: ({ signal }) => experience.guide(card, language, signal),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: 'always',
    networkMode: 'always',
  })
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])
  const save = useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: async (guide: SkillGuide) => {
      pending.current?.abort()
      const stop = new AbortController()
      pending.current = stop
      const blob = await experience.download(card, language, guide, stop.signal)
      stop.signal.throwIfAborted()
      return blob
    },
    retry: false,
    gcTime: 0,
    networkMode: 'always',
  })
  const data = !preview.error && !save.error ? preview.data : undefined
  const busy = save.isPending
  const fail = preview.error || save.error
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) close()
      }}
    >
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>{tx('xpBundle', { n: card.number })}</DialogTitle>
          <DialogDescription>{tx('xpSafety')}</DialogDescription>
        </DialogHeader>
        <DialogBody className="xp-package">
          <div className="xp-pack-title">
            <strong dir="auto">{card.package.title}</strong>
            <SegmentedControl<GuideLanguage>
              aria-label={tx('xpKitLanguage')}
              size="sm"
              value={language}
              disabled={busy}
              onValueChange={(v) => {
                save.reset()
                setLanguage(v)
              }}
              options={[
                { value: 'zh', label: '中文' },
                { value: 'en', label: 'EN' },
                { value: 'ko', label: '한국어' },
              ]}
            />
          </div>
          <SegmentedControl<FileKey>
            aria-label={tx('xpKitFiles')}
            size="sm"
            value={file}
            fullWidth
            onValueChange={pick}
            options={[
              ...(camera
                ? [{ value: 'frame_map' as const, label: tx('xpTimes') }]
                : []),
              { value: 'instructions', label: tx('xpGuide') },
              { value: 'reference', label: tx('xpRecipe') },
              { value: 'host_policy', label: tx('xpPolicy') },
            ]}
          />
          {preview.isPending && <output>{tx('loading')}</output>}
          {data && (
            <Contents
              key={data.sha256}
              data={data}
              file={file}
              card={card}
              trial={{ value, change, selected, select }}
            />
          )}
          <Problem reason={fail}>
            <Button
              variant="outline"
              size="sm"
              disabled={preview.isFetching}
              onClick={() => {
                void preview.refetch().then((next) => {
                  if (next.isSuccess) save.reset()
                })
              }}
            >
              {tx('retry')}
            </Button>
          </Problem>
        </DialogBody>
        <DialogFooter className="xp-pack-foot">
          {save.isSuccess && data && save.variables.sha256 === data.sha256 && (
            <output>
              <Check aria-hidden />
              {tx('xpKitOk')}
            </output>
          )}
          <Button variant="outline" onClick={close}>
            {tx('close')}
          </Button>
          <Button
            disabled={!data || preview.isFetching || busy}
            loading={busy}
            onClick={() => {
              if (data && !busy)
                save.mutate(data, {
                  onSuccess: (blob) =>
                    download(
                      blob,
                      data.name + '-v' + data.number + '-' + language + '.zip',
                    ),
                })
            }}
          >
            <ArrowDownToLine />
            {tx('xpKitGet')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function GuideButton({
  card,
  initial,
  disabled,
}: Choice & {
  disabled: boolean
}) {
  const [open, toggle] = useState(false)
  const tx = useText()
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        disabled={disabled}
        aria-haspopup="dialog"
        onClick={() => toggle(true)}
      >
        <FileArchive />
        {tx('xpKit')}
      </Button>
      {open && (
        <Bundle
          key={card.id}
          card={card}
          initial={initial}
          close={() => toggle(false)}
        />
      )}
    </>
  )
}

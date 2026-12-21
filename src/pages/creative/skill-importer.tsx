import { useId, useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { FileJson, Terminal, ArrowRight } from 'lucide-react'
import type { SkillPackage } from '@/api/creative-recipes'
import { studioSkills } from '@/api/creative-skills'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogBody,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { MutationErrorFeedback } from '@/lib/mutation-error-feedback'
import { Problem, useText } from './common'
import { download } from './download'
import { toolLabels } from './skill-model'
import { readSkill } from './skill-import'

export function SkillImporter({
  open,
  close,
}: {
  open: (seed: SkillPackage) => void
  close: () => void
}) {
  const tx = useText(),
    id = useId()
  const picker = useRef<HTMLInputElement>(null)
  const [text, paste] = useState('')
  const read = useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: readSkill,
    retry: false,
    networkMode: 'always',
    gcTime: 0,
  })
  const cli = useMutation({
    meta: { errorFeedback: MutationErrorFeedback.Local },
    mutationFn: studioSkills.cli,
    onSuccess: (v) => download(v, 'cairvo_skill.py'),
    retry: false,
    networkMode: 'always',
    gcTime: 0,
  })
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) close()
      }}
    >
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>{tx('skImportHeading')}</DialogTitle>
          <DialogDescription>{tx('skImportHint')}</DialogDescription>
        </DialogHeader>
        <DialogBody className="cs-form">
          <Input
            className="hidden"
            aria-label={tx('skImportFile')}
            ref={picker}
            type="file"
            hidden
            accept="application/json,.json"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) {
                paste('')
                read.mutate(file)
              }
              e.target.value = ''
            }}
          />
          <Button
            variant="outline"
            disabled={read.isPending}
            onClick={() => picker.current?.click()}
          >
            <FileJson />
            {tx('skImportFile')}
          </Button>
          <div className="sk-field">
            <Label htmlFor={id}>{tx('skJson')}</Label>
            <Textarea
              rows={3}
              id={id}
              value={text}
              disabled={read.isPending}
              onChange={(e) => {
                paste(e.target.value)
                read.reset()
              }}
            />
          </div>
          {text.trim() && (
            <Button
              variant="outline"
              size="sm"
              disabled={read.isPending}
              onClick={() => read.mutate(text)}
            >
              {tx('skCheck')}
            </Button>
          )}
          {read.isPending && <output>{tx('loading')}</output>}
          <Problem reason={read.error} />
          {read.data?.map(({ seed, clip }) => (
            <div className="cs-line sk-import-choice" key={clip ?? 0}>
              <div>
                <strong>
                  {clip
                    ? tx('skMoveClip', { n: clip, name: seed.title })
                    : seed.title}
                </strong>
                <p>{tx(toolLabels[seed.recipe.tool])}</p>
              </div>
              <Button size="sm" onClick={() => open(seed)}>
                {tx('skUse')}
                <ArrowRight />
              </Button>
            </div>
          ))}
          <div className="sk-cli">
            <strong>
              <Terminal />
              {tx('skCli')}
            </strong>
            <small>{tx('skCliHint')}</small>
            <Button
              size="sm"
              variant="ghost"
              loading={cli.isPending}
              onClick={() => cli.mutate()}
            >
              {tx('skCliDownload')}
            </Button>
            <Problem reason={cli.error} />
          </div>
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}

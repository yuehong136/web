import { versionTag } from '@/components/skill-use/format'
import { useState } from 'react'
import { matchesPackage } from '@/api/creative-checksum'
import type { SkillCamera } from '@/api/creative-recipes'
import type { MethodPreview } from '@/api/skill-use-contract'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogBody,
  DialogFooter,
} from '@/components/ui/dialog'
import { MethodReadable } from '@/components/skill-use/method-readable'
import {
  methodIssue,
  skillName,
  useDisclosure,
  useSkillText,
  type Choice,
} from '@/components/skill-use/model'
import { useText } from './common'
import { useTrialLocale } from './use-trial-locale'
import { FramePreview } from './skill-kit-frames'

class VersionMismatch extends Error {}

// A native operation is a complete package. Document previews intentionally
// disclose only the selected files, so their package digest is checked server-side.
async function verify({ context, pin }: MethodPreview) {
  if ('operation' in context) {
    const valid = await matchesPackage(
      {
        schema_version: 'cairvo-skill/1',
        title: context.name,
        recipe: context.operation,
      },
      pin.digest,
    )
    if (!valid) throw new VersionMismatch()
  }
}

// A local shortcut only. Never feed inferred timing into an operation or request.
// Ignore indices, frame rates and ranges. Keep the entered order for comparisons.
export function frameMentions(message: string) {
  const body = message.slice(0, 8192).normalize('NFKC')
  const values = new Set<number>()
  const pattern = /[1-9]\d{0,2}\s*(?:帧|幀|프레임|-?frames?\b)/gi
  for (const match of body.matchAll(pattern)) {
    const start = match.index
    const left = body.slice(Math.max(0, start - 16), start).trimEnd()
    const end = start + match[0].length
    const right = body.slice(end, end + 20).trimStart()
    if (
      /[\d.第到至~–—+-]$/.test(left) ||
      /[a-z]$/i.test(body[start - 1] ?? '') ||
      /^(?:率|\/|每秒|per\s+sec|째|번)/i.test(right)
    )
      continue
    const n = parseInt(match[0], 10)
    if (n >= 2 && n <= 288) values.add(n)
    if (values.size === 4) break
  }
  return [...values]
}

function Trial({ recipe, message }: { recipe: SkillCamera; message: string }) {
  const [mentions] = useState(() => frameMentions(message))
  const [value, change] = useState(String(mentions[0] ?? 72))
  const [selected, select] = useState<number>()
  const tx = useText()
  return (
    <div className="xp-map-panel">
      <div className="xp-map-row">
        {mentions.length ? (
          <>
            <span>{tx('xpFromMessage')}</span>
            <div className="xp-map-row">
              {mentions.map((n) => (
                <Button
                  key={n}
                  type="button"
                  size="sm"
                  variant={Number(value) === n ? 'outline' : 'ghost'}
                  aria-pressed={Number(value) === n}
                  onClick={() => change(String(n))}
                >
                  {tx('xpSpan', { n })}
                </Button>
              ))}
            </div>
          </>
        ) : (
          <span>{tx('xpTrialExample')}</span>
        )}
      </div>
      <FramePreview {...{ recipe, value, change, selected, select }} />
      <small>{tx('xpFrameTrial')}</small>
    </div>
  )
}

export function SkillProof({
  choice,
  message,
  confirmed,
  close,
}: {
  choice: Choice
  message: string
  confirmed: boolean
  close: () => void
}) {
  const tx = useText()
  const skillText = useSkillText()
  const words = useTrialLocale()
  const { use, name } = choice
  const { pin } = use
  const q = useDisclosure('agent', [use], verify)
  const item = q.data?.[0]
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) close()
      }}
    >
      <DialogContent modal size="lg">
        <DialogHeader>
          <DialogTitle className="[overflow-wrap:anywhere]">
            <bdi>{skillName(skillText, pin, name)}</bdi> ·{' '}
            {versionTag(pin.version)}
          </DialogTitle>
          <DialogDescription>
            {words.data
              ? tx(confirmed ? 'xpReceived' : 'xpSelection')
              : skillText(words.error ? 'failed' : 'busy')}
          </DialogDescription>
        </DialogHeader>
        {words.data && (
          <DialogBody className="mu-disclosure min-h-0 overflow-auto text-sm">
            <div className="mu-byline">
              {tx('xpVerify')} · {skillText(pin.provider)} ·{' '}
              <code>{pin.digest.slice(0, 12)}</code>
            </div>
            {q.error ? (
              <div role="alert">
                <p>
                  {q.error instanceof VersionMismatch
                    ? tx('xpPinMismatch')
                    : skillText(methodIssue(q.error))}
                </p>
                <Button
                  type="button"
                  disabled={q.isFetching}
                  size="sm"
                  variant="outline"
                  onClick={() => void q.refetch()}
                >
                  {skillText('retry')}
                </Button>
              </div>
            ) : item ? (
              <MethodReadable
                value={item.context}
                frame={(recipe) => <Trial recipe={recipe} message={message} />}
              />
            ) : (
              <output>{skillText('busy')}</output>
            )}
          </DialogBody>
        )}
        <DialogFooter>
          {words.data && (
            <span
              className="text-xs text-fg-muted"
              style={{ textWrap: 'balance' }}
            >
              {tx('xpProofOnly')}
            </span>
          )}
          {words.error && (
            <Button
              type="button"
              variant="ghost"
              disabled={words.isFetching}
              onClick={() => void words.refetch()}
            >
              {skillText('retry')}
            </Button>
          )}
          <Button type="button" variant="outline" onClick={close}>
            {skillText('close')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

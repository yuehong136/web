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

function Trial({ recipe }: { recipe: SkillCamera }) {
  const [value, change] = useState('72')
  const [selected, select] = useState<number>()
  const tx = useText()
  return (
    <div className="xp-map-panel">
      <FramePreview {...{ recipe, value, change, selected, select }} />
      <small>{tx('xpFrameTrial')}</small>
    </div>
  )
}

export function SkillProof({
  choice,
  confirmed,
  close,
}: {
  choice: Choice
  confirmed: boolean
  close: () => void
}) {
  const tx = useText()
  const t = useSkillText()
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
            <bdi>{skillName(t, pin, name)}</bdi> · v{pin.version}
          </DialogTitle>
          <DialogDescription>
            {words.data
              ? tx(confirmed ? 'xpReceived' : 'xpSelection')
              : t(words.error ? 'failed' : 'busy')}
          </DialogDescription>
        </DialogHeader>
        {words.data && (
          <DialogBody className="mu-disclosure min-h-0 overflow-auto text-sm">
            <div className="mu-byline">
              {tx('xpVerify')} · {t(pin.provider)} ·{' '}
              <code>{pin.digest.slice(0, 12)}</code>
            </div>
            {q.error ? (
              <div role="alert">
                <p>
                  {q.error instanceof VersionMismatch
                    ? tx('xpPinMismatch')
                    : t(methodIssue(q.error))}
                </p>
                <Button
                  type="button"
                  disabled={q.isFetching}
                  size="sm"
                  variant="outline"
                  onClick={() => void q.refetch()}
                >
                  {t('retry')}
                </Button>
              </div>
            ) : item ? (
              <MethodReadable
                value={item.context}
                frame={(recipe) => <Trial recipe={recipe} />}
              />
            ) : (
              <output>{t('busy')}</output>
            )}
          </DialogBody>
        )}
        <DialogFooter>
          {words.data && (
            <span className="text-xs text-fg-muted">{tx('xpProofOnly')}</span>
          )}
          {words.error && (
            <Button
              type="button"
              variant="ghost"
              disabled={words.isFetching}
              onClick={() => void words.refetch()}
            >
              {t('retry')}
            </Button>
          )}
          <Button type="button" variant="outline" onClick={close}>
            {t('close')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

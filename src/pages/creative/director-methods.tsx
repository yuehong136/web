import { SKILL_ENTRY } from '@/api/skill-identifiers'
import { versionTag } from '@/components/skill-use/format'
import { useState, type ReactNode } from 'react'
import { BookOpen, ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { methodKey, type MethodUse } from '@/api/skill-use-contract'
import { ChoiceRow } from '@/components/skill-use/choice-row'
import { MethodPicker, fromUse } from '@/components/skill-use/method-picker'
import {
  methodIssue,
  useDisclosure,
  useMethodOptions,
  useSkillText,
} from '@/components/skill-use/model'
import { MethodFrame } from './method-frame'
import { useText } from './common'
import type { Director } from './use-director'
import type { Mission, MissionDetail } from '@/api/creative-missions'

export function DirectorMethods({
  d,
  legacy,
}: {
  d: Director
  legacy: ReactNode
}) {
  const { scope: s } = d
  const [open, setOpen] = useState<MethodUse | true | null>(null)
  const tx = useSkillText(),
    text = useText()
  const { data } = useMethodOptions()
  const clips = d.selected.filter((r) => r.clip && s.targets.includes(r.id))
  const subject = clips.find((r) => r.id === d.focused?.id) ?? clips[0]
  const uses = s.methods?.uses ?? []
  const preview = useDisclosure('studio', uses)
  const paid = !!(s.image_id || s.video_id)
  const enabled = data?.enabled && data.studio
  function change(next: MethodUse[]) {
    if (next.length) d.changeScope({ methods: { host: 'studio', uses: next } })
    else {
      const scope = { ...s, previous_id: null }
      delete scope.methods
      d.patch({ scope })
    }
    setOpen(null)
  }
  if (!uses.length && (!enabled || s.skills.length || paid))
    return (
      <details className="sq-extra">
        <summary>
          <ChevronDown />
          {text('daSkills')}
          {s.skills.length > 0 && <b> · {s.skills.length}</b>}
        </summary>
        {paid && enabled && <small>{tx('locked')}</small>}
        {legacy}
      </details>
    )
  return (
    <div className="da-section">
      <div className="da-line">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setOpen(true)}
          disabled={!enabled}
        >
          <BookOpen />
          {tx('open')}
          {uses.length > 0 ? ' · ' + uses.length : null}
        </Button>
        {uses.length > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => change([])}
          >
            {text('daNone')}
          </Button>
        )}
      </div>
      {uses.length > 0 && (
        <>
          <ChoiceRow
            uses={uses}
            names={preview.data?.map((p) => p.name)}
            edit={enabled ? setOpen : undefined}
            remove={(i) => change(uses.filter((_, j) => i !== j))}
          />
          {preview.error && (
            <small role="alert">{tx(methodIssue(preview.error))}</small>
          )}
        </>
      )}
      {open && enabled && (
        <MethodPicker
          host="studio"
          goal={d.state.goal}
          options={data}
          uses={uses}
          frame={
            subject
              ? (recipe) => (
                  <MethodFrame key={subject.id} recipe={recipe} row={subject} />
                )
              : undefined
          }
          initial={open === true ? undefined : fromUse(open)}
          onClose={() => setOpen(null)}
          reason={(p) =>
            !d.model && !p.can_render
              ? 'modelNeeded'
              : s.arc &&
                  'operation' in p.context &&
                  p.context.operation.tool === 'title/1'
                ? 'continuity'
                : undefined
          }
          onApply={({ use }) => {
            const matches = (x: MethodUse) =>
              methodKey(x.pin) === methodKey(use.pin)
            change(
              uses.some(matches)
                ? uses.map((x) => (matches(x) ? use : x))
                : [...uses, use],
            )
          }}
        />
      )}
    </div>
  )
}

export function MissionMethods({
  m,
  shoots,
}: {
  m: Mission
  shoots?: MissionDetail['shoots']
}) {
  const tx = useSkillText()
  const methods = m.scope.methods
  if (!methods) return null
  return (
    <details className="sq-extra">
      <summary>
        <ChevronDown />
        {tx('methodList')} · {methods.uses.length}
      </summary>
      {methods.uses.map(({ pin, files }) => (
        <div key={methodKey(pin)} className="da-section">
          <strong>
            {(pin.provider === 'studio' &&
              (m.options.find((o) => o.id === pin.skill_id)?.title ||
                shoots?.find((s) => s.scope.skill?.id === pin.skill_id)?.scope
                  .skill?.title)) ||
              tx(pin.provider)}{' '}
            · {versionTag(pin.version)}
          </strong>
          <small>
            {pin.digest.slice(0, 16)} ·{' '}
            {[
              pin.provider === 'studio' ? 'cairvo-skill/1' : SKILL_ENTRY,
              ...files,
            ].join(' · ')}
          </small>
        </div>
      ))}
    </details>
  )
}

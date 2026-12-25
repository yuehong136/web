import { RefreshCw } from 'lucide-react'
import type { StageChoice } from '@/api/creative-stage'
import { versionTag } from '@/components/skill-use/format'
import { Checkbox } from '@/components/ui/checkbox'
import { Tool, useText } from '@/pages/creative/common'
import type { Stage } from '@/pages/creative/stage/use-stage'

// Up to four Skills are offered to the model, which names the one it follows.
export function GuideSelection({
  s,
  options,
  skills,
  selected,
  change,
}: {
  s: Stage
  options: StageChoice[]
  skills: StageChoice[]
  selected?: string[]
  change: (ids?: string[]) => void
}) {
  const tx = useText()
  const ids = selected ?? skills.map((c) => c.pin.version_id)
  return (
    <div className="pg-stack">
      <div className="pg-row">
        <strong>{tx('pgAssigned')}</strong>
        <span className="pg-push" />
        <span>{skills.length > 1 ? tx('pgDiscover') : null}</span>
        <Tool
          label={tx('pgLoadSkills')}
          disabled={s.catalog.isFetching}
          onClick={() => {
            change(undefined)
            void s.catalog.refetch()
          }}
        >
          <RefreshCw />
        </Tool>
      </div>
      <div className="pg-methods">
        {options.map((c) => {
          const key = c.pin.version_id
          const picked = ids.includes(key)
          return (
            <div className="pg-method" key={key}>
              <Checkbox
                checked={picked}
                aria-label={c.name}
                disabled={!picked && ids.length >= 4}
                onCheckedChange={(v) =>
                  change(v ? [...ids, key] : ids.filter((id) => id !== key))
                }
              />
              <details>
                <summary>
                  <span>{c.name}</span> <code>{versionTag(c.pin.version)}</code>
                </summary>
                <p>{c.description}</p>
                <code>{c.pin.digest.slice(0, 12)}</code>
              </details>
            </div>
          )
        })}
      </div>
      {!skills.length && <p className="pg-help">{tx('pgCheckPin')}</p>}
    </div>
  )
}

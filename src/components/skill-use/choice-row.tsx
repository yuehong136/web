import { versionTag } from './format'
import { BookOpen, X } from 'lucide-react'
import { methodKey, type MethodUse } from '@/api/skill-use-contract'
import { skillName, useSkillText, type Choice } from './model'

export function applyChoice<T extends Choice>(items: T[], choice: T) {
  const key = methodKey(choice.use.pin)
  return items.some((x) => methodKey(x.use.pin) === key)
    ? items.map((x) => (methodKey(x.use.pin) === key ? choice : x))
    : [...items, choice]
}
export function ChoiceRow({
  uses,
  names,
  edit,
  remove,
  disabled = false,
}: {
  uses: MethodUse[]
  names?: string[]
  edit?: (use: MethodUse) => void
  remove?: (index: number) => void
  disabled?: boolean
}) {
  const tx = useSkillText()
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-space-xs">
      {uses.map((use, i) => {
        const p = use.pin
        const name = skillName(tx, p, names?.[i] ?? tx(p.provider))
        const content = (
          <>
            <BookOpen className="size-icon-sm shrink-0" aria-hidden />
            <bdi className="max-w-56 min-w-0 truncate">{name}</bdi>
            <span className="max-w-24 truncate">{versionTag(p.version)}</span>
          </>
        )
        const style =
          'flex min-h-[var(--control-height-sm)] min-w-0 items-center gap-space-xs rounded-radius-md px-space-sm focus-visible:ring-2 focus-visible:ring-line-focus'
        return (
          <span
            className="flex max-w-full min-w-0 items-center rounded-radius-md bg-accent-soft text-xs text-accent-fg"
            key={methodKey(p)}
          >
            {edit ? (
              <button
                type="button"
                disabled={disabled}
                className={style}
                aria-haspopup="dialog"
                title={tx('preview') + ' · ' + name}
                onClick={() => edit(use)}
              >
                {content}
              </button>
            ) : (
              <span className={style} title={name}>
                {content}
              </span>
            )}
            {remove && (
              <button
                type="button"
                className="inline-flex min-h-[var(--control-height-sm)] min-w-[var(--control-height-sm)] shrink-0 items-center justify-center rounded-radius-md hover:bg-fill-hover focus-visible:ring-2 focus-visible:ring-line-focus"
                aria-label={tx('remove', { name })}
                disabled={disabled}
                onClick={() => remove(i)}
              >
                <X className="size-icon-sm" aria-hidden />
              </button>
            )}
          </span>
        )
      })}
    </div>
  )
}

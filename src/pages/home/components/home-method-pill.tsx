import { BookOpen } from 'lucide-react'
import {
  useMethodOptions,
  useSkillText,
} from '@/components/skill-use/use-method-options'
import type { MethodSession } from '../hooks/use-home-methods'
import {
  COMPOSER_PILL,
  COMPOSER_PILL_IDLE,
  COMPOSER_PILL_ON,
} from '@/components/patterns/chat/composer-pill'

export function MethodPill({
  desk,
  disabled,
}: {
  desk: MethodSession
  disabled: boolean
}) {
  const { data } = useMethodOptions()
  const tx = useSkillText()
  if (!data?.enabled) return null
  const active = desk.choices.length > 0 || desk.panel?.kind === 'pick'
  return (
    <button
      type="button"
      className={`${COMPOSER_PILL} ${active ? COMPOSER_PILL_ON : COMPOSER_PILL_IDLE} sm:px-space-sm`}
      aria-label={tx('open')}
      title={tx('open')}
      aria-haspopup="dialog"
      disabled={disabled}
      onClick={() => desk.open({ kind: 'pick' })}
    >
      <BookOpen aria-hidden />
      <span className="hidden sm:inline">{tx('short')}</span>
    </button>
  )
}

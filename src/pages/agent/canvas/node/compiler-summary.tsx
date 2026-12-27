import { useTranslation } from 'react-i18next'
import { useCompilerGroups } from '../../hooks/use-compiler-groups'
import { LabelCard } from './card'

export function CompilerSummary({ value }: { value: unknown }) {
  const { t } = useTranslation()
  const ids = Array.isArray(value)
    ? value.filter((id): id is string => typeof id === 'string' && !!id.trim())
    : []
  const { options } = useCompilerGroups(ids.length > 0)
  if (!ids.length) return null
  return (
    <LabelCard className="mt-space-xs">
      {t('flow.compilerGroups')}
      <ul className="text-fg">
        {ids.map((id, index) => {
          const name = options.find((option) => option.id === id)?.name || id
          return (
            <li key={index} className="truncate" title={name}>
              {name}
            </li>
          )
        })}
      </ul>
    </LabelCard>
  )
}

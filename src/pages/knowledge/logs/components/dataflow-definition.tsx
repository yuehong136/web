import { useTranslation } from 'react-i18next'
import { parserFileTypeOrder } from '@/pages/agent/form/parser/utils'

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

// Historical entries may still carry runtime values. Read only static edges,
// operator names and the Parser's input/output formats, never its actual output.
function definitionSteps(dsl: unknown) {
  if (!record(dsl) || !record(dsl.components)) return []
  const steps = new Map<
    string,
    { name: string; targets: unknown[]; formats: string[] }
  >()
  for (const [id, component] of Object.entries(dsl.components)) {
    if (!record(component) || !record(component.obj)) continue
    const { component_name: name, params } = component.obj
    if (typeof name !== 'string' || !name) continue
    const formats: string[] = []
    if (name === 'Parser' && record(params)) {
      const legacy = record(params.setups) ? params.setups : {}
      for (const family of [...parserFileTypeOrder, 'epub']) {
        const setup = Object.hasOwn(params, family)
          ? params[family]
          : legacy[family]
        const format = record(setup) ? setup.output_format : null
        if (
          typeof format === 'string' &&
          /^(?:html|json|markdown|text)$/.test(format)
        ) {
          formats.push(`${family} → ${format}`)
        }
      }
    }
    steps.set(id, {
      name,
      targets: Array.isArray(component.downstream) ? component.downstream : [],
      formats,
    })
  }
  return Array.from(steps, ([id, { name, targets, formats }]) => {
    const next = targets.flatMap((key) =>
      typeof key === 'string' && steps.has(key) ? [steps.get(key)!.name] : [],
    )
    return {
      id,
      label: [name, next.join(', ')].filter(Boolean).join(' → '),
      formats,
    }
  })
}

export function DataflowDefinition({ dsl }: { dsl: unknown }) {
  const { t } = useTranslation()
  const steps = definitionSteps(dsl)
  if (!steps.length) return null
  return (
    <details className="border-t border-line-subtle pt-space-md">
      <summary className="cursor-pointer text-sm font-semibold text-fg">
        {t('knowledge.logs.detail.definition')}
      </summary>
      <ul className="mt-space-sm space-y-space-sm break-words text-fg">
        {steps.map(({ id, label, formats }) => (
          <li key={id}>
            {label}
            {formats.length ? (
              <div className="mt-space-xs text-xs leading-relaxed text-fg-muted">
                {formats.join(' · ')}
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </details>
  )
}

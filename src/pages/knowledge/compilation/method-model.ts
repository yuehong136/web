import { useTranslation } from 'react-i18next'
import { APIError } from '@/api/client'
import {
  compiledDraft,
  type CompiledDesk,
  type MethodCitation,
  type MethodDraft,
  type MethodEntry,
} from '@/api/compiled-methods'
import type { compilation } from '@/locales/en-US/compilation'

type Labels = typeof compilation
type Key =
  Extract<keyof Labels, `method${string}`> extends `method${infer K}`
    ? Uncapitalize<K>
    : never
export function useAuthorText() {
  const { t } = useTranslation()
  return (key: Key, args?: Record<string, string | number>) =>
    t(
      'knowledge.compilation.method' + key[0].toUpperCase() + key.slice(1),
      args ?? {},
    )
}
export function issue(error: unknown): Key {
  if (error instanceof APIError) {
    if (error.code === 'METHOD_PRIVATE_VALUE') return 'localLeak'
    if ([401, 403, 404].includes(error.status)) return 'blocked'
    if (error.status === 409) return 'mismatch'
    if (error.status === 413) return 'tooLong'
  }
  return 'failLoad'
}
export type Rule = Omit<MethodDraft['checks'][number], 'source'> & {
  citation?: MethodCitation
}
export type Form = Omit<MethodDraft, 'checks'> & { checks: Rule[] }
export type Step = 'plan' | 'test' | 'review'
export function blankRule(): Rule {
  return { instruction: '', kind: 'max_chars', basis: 'direct', value: '' }
}
export function detail(item: CompiledDesk['active']): MethodEntry | null {
  return item && 'draft' in item ? item : null
}
export function fromRecord(item: MethodEntry | null): Form {
  if (!item)
    return {
      title: '',
      trigger: '',
      exclude: '',
      inputs: '',
      deliverable: '',
      eligible: '',
      example: '',
      unrelated: '',
      checks: [blankRule()],
    }
  const { checks, ...meta } = item.draft
  return {
    ...meta,
    checks: checks.map(({ instruction, basis, value, kind }, i) => ({
      instruction,
      basis,
      value,
      kind,
      citation: item.changed.includes(i) ? undefined : item.citations[i],
    })),
  }
}
export function ready(form: Form) {
  return compiledDraft.safeParse({
    ...form,
    checks: form.checks.map(({ citation, ...rule }) => ({
      ...rule,
      source: citation?.source,
    })),
  })
}
export function navigateTo(target: string) {
  const el = document.getElementById(target)
  if (el) {
    el.focus({ preventScroll: true })
    el.scrollIntoView({ block: 'start' })
  }
}

import {
  DelimiterFormField,
  MaxTokenNumberFormField,
} from '@/components/forms/KnowledgeFormFields'

export function KnowledgeGraphConfiguration() {
  return (
    <div className="space-y-space-lg">
      <MaxTokenNumberFormField max={16384} />
      <DelimiterFormField />
    </div>
  )
}

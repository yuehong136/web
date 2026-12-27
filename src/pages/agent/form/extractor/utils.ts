import type { OutputMap } from '../components/output'

export const maxAutoTags = 10

export const extractorFieldName = {
  Summary: 'summary',
  Keywords: 'keywords',
  Questions: 'questions',
  Metadata: 'metadata',
  Toc: 'toc',
} as const

export const extractorOutputs: OutputMap = {
  chunks: { type: 'Array<Object>', value: [] },
}

export const extractorPromptPresetMap: Record<
  string,
  { sys_prompt: string; prompts: string }
> = {
  [extractorFieldName.Summary]: {
    sys_prompt:
      'Extract a concise summary for each chunk. Keep factual details and avoid unrelated commentary.',
    prompts: 'Summarize the following content:\n\n{Parser@text}',
  },
  [extractorFieldName.Keywords]: {
    sys_prompt:
      'Extract a compact list of keywords for each chunk. Return the keywords as plain text.',
    prompts: 'Extract the most important keywords from:\n\n{Parser@text}',
  },
  [extractorFieldName.Questions]: {
    sys_prompt:
      'Generate answerable questions grounded in the chunk content. Focus on high-signal questions only.',
    prompts: 'Generate grounded questions for:\n\n{Parser@text}',
  },
  [extractorFieldName.Metadata]: {
    sys_prompt:
      'Extract structured metadata grounded in the chunk content. Do not invent missing values.',
    prompts: 'Extract useful metadata fields from:\n\n{Parser@text}',
  },
  [extractorFieldName.Toc]: {
    sys_prompt: '',
    prompts: 'Generate a table of contents from the chunk sequence.',
  },
}

export function getExtractorPromptPreset(fieldName?: string): {
  sys_prompt: string
  prompts: string
} {
  if (fieldName === '') return { sys_prompt: '', prompts: '' }
  return (
    extractorPromptPresetMap[fieldName || ''] ||
    extractorPromptPresetMap[extractorFieldName.Summary]!
  )
}

function unwrapPromptsFromDsl(value: unknown): string | undefined {
  if (typeof value === 'string') {
    return value
  }

  if (Array.isArray(value)) {
    const userEntry = value.find((entry) => {
      if (!entry || typeof entry !== 'object') {
        return false
      }
      return (entry as { role?: string }).role === 'user'
    }) as { content?: unknown } | undefined

    if (userEntry && typeof userEntry.content === 'string') {
      return userEntry.content
    }

    const firstEntry = value[0] as { content?: unknown } | undefined
    if (firstEntry && typeof firstEntry.content === 'string') {
      return firstEntry.content
    }
  }

  return undefined
}

export function normalizeExtractorFormForStore(
  form: Record<string, unknown> = {},
) {
  const fieldName =
    typeof form.field_name === 'string'
      ? form.field_name
      : 'auto_keywords' in form ||
          'auto_questions' in form ||
          'auto_tags' in form ||
          'tag_file_id' in form
        ? ''
        : extractorFieldName.Summary
  const preset = getExtractorPromptPreset(fieldName)
  const prompts = unwrapPromptsFromDsl(form.prompts)

  return {
    ...form,
    field_name: fieldName,
    auto_keywords: form.auto_keywords ?? 0,
    auto_questions: form.auto_questions ?? 0,
    auto_tags: form.auto_tags ?? 0,
    tag_file_id: typeof form.tag_file_id === 'string' ? form.tag_file_id : '',
    sys_prompt:
      typeof form.sys_prompt === 'string' ? form.sys_prompt : preset.sys_prompt,
    prompts: typeof prompts === 'string' ? prompts : preset.prompts,
    outputs: extractorOutputs,
  }
}

export function serializeExtractorFormForDsl(
  form: Record<string, unknown> = {},
) {
  const nextForm = normalizeExtractorFormForStore(form)

  return {
    ...nextForm,
    outputs: extractorOutputs,
    prompts: typeof nextForm.prompts === 'string' ? nextForm.prompts : '',
  }
}

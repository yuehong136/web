// Retrieval requests use English language names in every UI locale.
export const retrievalLanguages = [
  'English',
  'Chinese',
  'Spanish',
  'French',
  'German',
  'Japanese',
  'Korean',
  'Vietnamese',
  'Dutch',
] as const

function languageOption(value: string) {
  return { label: value, value }
}

export const searchLanguageOptions = [
  ...retrievalLanguages,
  'Arabic',
  'Turkish',
].map(languageOption)
export const agentLanguageOptions = [
  'Chinese',
  'English',
  'Japanese',
  'Korean',
  'French',
  'German',
  'Spanish',
  'Dutch',
].map(languageOption)

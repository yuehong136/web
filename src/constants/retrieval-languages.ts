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

export const searchLanguageOptions = [
  ...retrievalLanguages,
  'Arabic',
  'Turkish',
].map((value) => ({ value }))
export const agentLanguageOptions = [
  'Chinese',
  'English',
  'Japanese',
  'Korean',
  'French',
  'German',
  'Spanish',
  'Dutch',
].map((value) => ({ value }))

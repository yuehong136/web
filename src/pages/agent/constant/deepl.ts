import { AgentGlobals } from './agent-globals'

export const initialDeepLValues = {
  query: `{${AgentGlobals.SysQuery}}`,
  source_lang: 'ZH',
  target_lang: 'EN-GB',
  outputs: { formalized_content: { value: '', type: 'string' } },
}

// English and Portuguese require a region only when used as the target.
const shared =
  'AR BG CS DA DE EL ES ET FI FR HU ID IT JA KO LT LV NB NL PL RO RU SK SL SV TR UK ZH'.split(
    ' ',
  )
export const sourceLanguages = [...shared, 'EN', 'PT'].sort()
export const targetLanguages = [
  ...shared,
  'EN-GB',
  'EN-US',
  'PT-BR',
  'PT-PT',
].sort()

// Choices the parser forms and the Agent canvas both list. They live apart from
// `@/types/knowledge-form` because that module builds the form schemas, and a
// page that only needs a label should not load the full `zod` for it.

// MinerU 解析方法选项
export const MineruParseMethodOptions = [
  { label: 'Auto', value: 'auto' },
  { label: 'Text', value: 'txt' },
  { label: 'OCR', value: 'ocr' },
] as const

// MinerU 语言选项
export const MineruLanguageOptions = [
  { label: 'English', value: 'English' },
  { label: 'Chinese', value: 'Chinese' },
  { label: 'Traditional Chinese', value: 'Traditional Chinese' },
  { label: 'Russian', value: 'Russian' },
  { label: 'Ukrainian', value: 'Ukrainian' },
  { label: 'Indonesian', value: 'Indonesian' },
  { label: 'Spanish', value: 'Spanish' },
  { label: 'Vietnamese', value: 'Vietnamese' },
  { label: 'Japanese', value: 'Japanese' },
  { label: 'Korean', value: 'Korean' },
  { label: 'Portuguese BR', value: 'Portuguese BR' },
  { label: 'German', value: 'German' },
  { label: 'French', value: 'French' },
  { label: 'Italian', value: 'Italian' },
  { label: 'Tamil', value: 'Tamil' },
  { label: 'Telugu', value: 'Telugu' },
  { label: 'Kannada', value: 'Kannada' },
  { label: 'Thai', value: 'Thai' },
  { label: 'Greek', value: 'Greek' },
  { label: 'Hindi', value: 'Hindi' },
] as const

// Core PDF parsers need no tenant model or optional server integration.
// Configured OCR/vision candidates are built from the tenant model contract.
export const LayoutRecognizeOptions = [
  { label: 'DeepDOC', value: 'DeepDOC' },
  { label: '纯文本', value: 'Plain Text' },
] as const

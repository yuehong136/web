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
  { value: 'English' },
  { value: 'Chinese' },
  { value: 'Traditional Chinese' },
  { value: 'Russian' },
  { value: 'Ukrainian' },
  { value: 'Indonesian' },
  { value: 'Spanish' },
  { value: 'Vietnamese' },
  { value: 'Japanese' },
  { value: 'Korean' },
  { value: 'Portuguese BR' },
  { value: 'German' },
  { value: 'French' },
  { value: 'Italian' },
  { value: 'Tamil' },
  { value: 'Telugu' },
  { value: 'Kannada' },
  { value: 'Thai' },
  { value: 'Greek' },
  { value: 'Hindi' },
] as const

// Core PDF parsers need no tenant model or optional server integration.
// Configured OCR/vision candidates are built from the tenant model contract.
export const LayoutRecognizeOptions = [
  { label: 'DeepDOC', value: 'DeepDOC' },
  { label: '纯文本', value: 'Plain Text' },
] as const

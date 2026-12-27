import { parserCleanupDefaults, normalizeParserCleanup } from './cleanup'
import type { OutputMap } from '../components/output'
import { pdfProviderFields } from './pdf-provider-fields'
import { allPdfPages, isPdfModelId, normalizePdfSetup } from './pdf-pages'
import type { ParserSetupFormValue } from './schema'
import {
  cloneValue,
  normalizeBoolean,
  normalizeOptionalString,
  normalizeStringArray,
  stripUndefined,
} from './value-utils'

export const ParserFileType = {
  PDF: 'pdf',
  Html: 'html',
  Spreadsheet: 'spreadsheet',
  Image: 'image',
  Email: 'email',
  TextMarkdown: 'markdown',
  TextCode: 'text&code',
  Doc: 'doc',
  Docx: 'docx',
  Slides: 'slides',
  Audio: 'audio',
  Video: 'video',
} as const

export const ParserParseMethod = {
  DeepDOC: 'deepdoc',
  PlainText: 'plain_text',
  Docling: 'docling',
  TCADPParser: 'tcadp parser',
  OCR: 'ocr',
} as const

export const ParserPreprocessValue = {
  MainContent: 'main_content',
  SectionTitle: 'title',
  Abstract: 'abstract',
  Author: 'author',
} as const

export const ParserEmailField = {
  From: 'from',
  To: 'to',
  Cc: 'cc',
  Bcc: 'bcc',
  Date: 'date',
  Subject: 'subject',
  Body: 'body',
  Attachments: 'attachments',
  Metadata: 'metadata',
} as const

export type ParserFileTypeValue =
  (typeof ParserFileType)[keyof typeof ParserFileType]

export type ParserSetupValue = ParserSetupFormValue

// RAGFlow's legacy `.doc` parser does not consume this flag, even though its
// current web serializer forwards it. Keep the capability tied to runtime use.
const parserMediaFlatteningFileTypes: ReadonlySet<string> = new Set([
  ParserFileType.PDF,
  ParserFileType.Spreadsheet,
  ParserFileType.TextMarkdown,
  ParserFileType.Docx,
])

export function supportsParserMediaFlattening(fileType?: string) {
  return !!fileType && parserMediaFlatteningFileTypes.has(fileType)
}

export const parserFileTypeOrder: ParserFileTypeValue[] = [
  ParserFileType.PDF,
  ParserFileType.Spreadsheet,
  ParserFileType.Image,
  ParserFileType.Email,
  ParserFileType.TextMarkdown,
  ParserFileType.TextCode,
  ParserFileType.Html,
  ParserFileType.Doc,
  ParserFileType.Docx,
  ParserFileType.Slides,
  ParserFileType.Audio,
  ParserFileType.Video,
]

export const parserDefaultVisibleFileTypes: ParserFileTypeValue[] =
  parserFileTypeOrder.filter(
    (type) => type !== ParserFileType.Audio && type !== ParserFileType.Video,
  )

export const parserOutputs: OutputMap = {
  markdown: { type: 'string', value: '' },
  text: { type: 'string', value: '' },
  html: { type: 'string', value: '' },
  json: { type: 'Array<object>', value: [] },
}

export const parserFileTypeSuffixMap: Record<ParserFileTypeValue, string[]> = {
  [ParserFileType.Html]: ['htm', 'html'],
  [ParserFileType.PDF]: ['pdf'],
  [ParserFileType.Spreadsheet]: ['xls', 'xlsx', 'csv', 'tsv'],
  [ParserFileType.Image]: ['jpg', 'jpeg', 'png', 'gif'],
  [ParserFileType.Email]: ['eml', 'msg'],
  [ParserFileType.TextMarkdown]: ['md', 'markdown', 'mdx'],
  [ParserFileType.TextCode]: [
    'txt',
    'py',
    'js',
    'java',
    'c',
    'cpp',
    'h',
    'php',
    'go',
    'ts',
    'sh',
    'cs',
    'kt',
    'sql',
  ],
  [ParserFileType.Doc]: ['doc'],
  [ParserFileType.Docx]: ['docx'],
  [ParserFileType.Slides]: ['pptx', 'ppt'],
  [ParserFileType.Audio]: [
    'da',
    'wave',
    'wav',
    'mp3',
    'aac',
    'flac',
    'ogg',
    'aiff',
    'au',
    'midi',
    'wma',
    'realaudio',
    'vqf',
    'oggvorbis',
    'ape',
  ],
  [ParserFileType.Video]: ['mp4', 'avi', 'mkv'],
}

export const parserVisibleOutputFormatsMap: Record<
  ParserFileTypeValue,
  string[]
> = {
  [ParserFileType.Html]: ['text', 'json'],
  [ParserFileType.PDF]: ['json', 'markdown'],
  [ParserFileType.Spreadsheet]: ['json', 'html'],
  [ParserFileType.Image]: ['json'],
  [ParserFileType.Email]: ['text', 'json'],
  [ParserFileType.TextMarkdown]: ['text', 'json'],
  [ParserFileType.TextCode]: ['text', 'json'],
  [ParserFileType.Doc]: ['json', 'markdown'],
  [ParserFileType.Docx]: ['json', 'markdown'],
  [ParserFileType.Slides]: ['json'],
  [ParserFileType.Audio]: ['text'],
  [ParserFileType.Video]: ['text'],
}

export const parserVisibleParseMethodsMap: Partial<
  Record<ParserFileTypeValue, string[]>
> = {
  [ParserFileType.PDF]: [
    ParserParseMethod.DeepDOC,
    ParserParseMethod.PlainText,
    ParserParseMethod.Docling,
    ParserParseMethod.TCADPParser,
  ],
  [ParserFileType.Spreadsheet]: [
    ParserParseMethod.DeepDOC,
    ParserParseMethod.TCADPParser,
  ],
  [ParserFileType.Slides]: [
    ParserParseMethod.DeepDOC,
    ParserParseMethod.TCADPParser,
  ],
  [ParserFileType.Image]: [ParserParseMethod.OCR],
}

export const parserPreprocessOptionsMap: Partial<
  Record<ParserFileTypeValue, string[]>
> = {
  [ParserFileType.PDF]: [
    ParserPreprocessValue.MainContent,
    ParserPreprocessValue.SectionTitle,
    ParserPreprocessValue.Abstract,
    ParserPreprocessValue.Author,
  ],
  [ParserFileType.Spreadsheet]: [ParserPreprocessValue.MainContent],
  [ParserFileType.TextMarkdown]: [
    ParserPreprocessValue.MainContent,
    ParserPreprocessValue.SectionTitle,
  ],
  [ParserFileType.TextCode]: [ParserPreprocessValue.MainContent],
  [ParserFileType.Doc]: [
    ParserPreprocessValue.MainContent,
    ParserPreprocessValue.SectionTitle,
  ],
  [ParserFileType.Docx]: [
    ParserPreprocessValue.MainContent,
    ParserPreprocessValue.SectionTitle,
  ],
  [ParserFileType.Slides]: [ParserPreprocessValue.MainContent],
}

const defaultParserSetupMap: Record<ParserFileTypeValue, ParserSetupValue> = {
  [ParserFileType.Html]: {
    fileFormat: ParserFileType.Html,
    output_format: 'json',
    suffix: parserFileTypeSuffixMap[ParserFileType.Html],
  },
  [ParserFileType.PDF]: {
    fileFormat: ParserFileType.PDF,
    pages: [[1, allPdfPages]],
    output_format: 'json',
    parse_method: ParserParseMethod.DeepDOC,
    lang: 'Chinese',
    preprocess: [ParserPreprocessValue.MainContent],
    suffix: parserFileTypeSuffixMap[ParserFileType.PDF],
    table_result_type: '1',
    markdown_image_response_type: '1',
    mineru_parse_method: 'auto',
    mineru_formula_enable: true,
    mineru_table_enable: true,
    mineru_lang: 'English',
    paddleocr_parse_method: 'raw',
    docling_parse_method: 'raw',
  },
  [ParserFileType.Spreadsheet]: {
    fileFormat: ParserFileType.Spreadsheet,
    output_format: 'html',
    parse_method: ParserParseMethod.DeepDOC,
    preprocess: [ParserPreprocessValue.MainContent],
    suffix: parserFileTypeSuffixMap[ParserFileType.Spreadsheet],
    table_result_type: '1',
    markdown_image_response_type: '1',
  },
  [ParserFileType.Image]: {
    fileFormat: ParserFileType.Image,
    output_format: 'json',
    parse_method: ParserParseMethod.OCR,
    lang: 'Chinese',
    suffix: parserFileTypeSuffixMap[ParserFileType.Image],
    system_prompt: '',
  },
  [ParserFileType.Email]: {
    fileFormat: ParserFileType.Email,
    output_format: 'json',
    suffix: parserFileTypeSuffixMap[ParserFileType.Email],
    fields: Object.values(ParserEmailField),
  },
  [ParserFileType.TextMarkdown]: {
    fileFormat: ParserFileType.TextMarkdown,
    output_format: 'json',
    preprocess: [ParserPreprocessValue.MainContent],
    suffix: parserFileTypeSuffixMap[ParserFileType.TextMarkdown],
  },
  [ParserFileType.TextCode]: {
    fileFormat: ParserFileType.TextCode,
    output_format: 'json',
    preprocess: [ParserPreprocessValue.MainContent],
    suffix: parserFileTypeSuffixMap[ParserFileType.TextCode],
  },
  [ParserFileType.Doc]: {
    fileFormat: ParserFileType.Doc,
    output_format: 'json',
    preprocess: [ParserPreprocessValue.MainContent],
    suffix: parserFileTypeSuffixMap[ParserFileType.Doc],
  },
  [ParserFileType.Docx]: {
    fileFormat: ParserFileType.Docx,
    output_format: 'json',
    preprocess: [ParserPreprocessValue.MainContent],
    suffix: parserFileTypeSuffixMap[ParserFileType.Docx],
  },
  [ParserFileType.Slides]: {
    fileFormat: ParserFileType.Slides,
    output_format: 'json',
    parse_method: ParserParseMethod.DeepDOC,
    preprocess: [ParserPreprocessValue.MainContent],
    suffix: parserFileTypeSuffixMap[ParserFileType.Slides],
    table_result_type: '1',
    markdown_image_response_type: '1',
  },
  [ParserFileType.Audio]: {
    fileFormat: ParserFileType.Audio,
    output_format: 'text',
    suffix: parserFileTypeSuffixMap[ParserFileType.Audio],
    llm_id: '',
  },
  [ParserFileType.Video]: {
    fileFormat: ParserFileType.Video,
    output_format: 'text',
    suffix: parserFileTypeSuffixMap[ParserFileType.Video],
    llm_id: '',
    prompt: '',
  },
}

export const initialParserFormValues = {
  outputs: parserOutputs,
  setups: parserDefaultVisibleFileTypes.map((fileType) =>
    getDefaultParserSetup(fileType),
  ),
}

function withRequiredPreprocessValues(
  fileType: string | undefined,
  values: string[],
) {
  const allowedValues =
    parserPreprocessOptionsMap[fileType as ParserFileTypeValue]

  if (!allowedValues?.length) {
    return []
  }

  const allowedValueSet = new Set(allowedValues)
  const nextValues = values.filter((item) => allowedValueSet.has(item))
  if (!allowedValueSet.has(ParserPreprocessValue.MainContent)) {
    return nextValues
  }

  return Array.from(new Set([ParserPreprocessValue.MainContent, ...nextValues]))
}

function buildCommonSerializedSetup(item: ParserSetupValue) {
  return {
    output_format: item.output_format,
    suffix: normalizeStringArray(item.suffix),
  }
}

export function getDefaultParserSetup(fileType: string): ParserSetupValue {
  const setup = defaultParserSetupMap[fileType as ParserFileTypeValue]
  const baseSetup = setup || { fileFormat: fileType }

  return cloneValue({
    ...baseSetup,
    ...parserCleanupDefaults(fileType),
    ...(supportsParserMediaFlattening(fileType)
      ? { flatten_media_to_text: false }
      : {}),
  })
}

export function getDefaultParserSetups() {
  return parserFileTypeOrder.map((fileType) => getDefaultParserSetup(fileType))
}

export function getDefaultVisibleParserSetups() {
  return parserDefaultVisibleFileTypes.map((fileType) =>
    getDefaultParserSetup(fileType),
  )
}

export function normalizeParserPreprocess(
  fileType: string | undefined,
  value: unknown,
) {
  return withRequiredPreprocessValues(fileType, normalizeStringArray(value))
}

export function isParserMethodEqual(
  value: string | undefined,
  expected: string,
) {
  return value?.trim().toLowerCase() === expected.trim().toLowerCase()
}

export function isParserMethodFromProvider(
  value: string | undefined,
  providerName: string,
) {
  return (
    value?.trim().toLowerCase().endsWith(`@${providerName.toLowerCase()}`) ||
    false
  )
}

export function normalizeParserSetup(
  value: unknown,
  fallbackFileType?: string,
): ParserSetupValue {
  const rawValue = (
    value && typeof value === 'object' ? value : {}
  ) as ParserSetupValue
  const fileFormat = rawValue.fileFormat || fallbackFileType || ''
  const baseValue = getDefaultParserSetup(fileFormat)
  // Serialization can happen before the model inventory loads (for
  // example when saving a different card). Keep only saved provider fields.
  const registered =
    fileFormat === ParserFileType.PDF && isPdfModelId(rawValue.parse_method)
  const outputFormat =
    normalizeOptionalString(rawValue.output_format) || baseValue.output_format
  const parser =
    fileFormat === ParserFileType.PDF
      ? normalizePdfSetup(rawValue, baseValue)
      : {
          parse_method:
            normalizeOptionalString(rawValue.parse_method) ||
            normalizeOptionalString(rawValue.layout_recognizer) ||
            baseValue.parse_method,
        }

  return {
    ...baseValue,
    ...rawValue,
    ...normalizeParserCleanup(fileFormat, rawValue),
    fileFormat,
    suffix: normalizeStringArray(rawValue.suffix ?? baseValue.suffix),
    output_format: outputFormat,
    ...parser,
    preprocess: normalizeParserPreprocess(
      fileFormat,
      rawValue.preprocess ?? baseValue.preprocess,
    ),
    fields: normalizeStringArray(rawValue.fields ?? baseValue.fields),
    flatten_media_to_text: supportsParserMediaFlattening(fileFormat)
      ? (normalizeBoolean(
          rawValue.flatten_media_to_text,
          baseValue.flatten_media_to_text,
        ) ?? false)
      : undefined,
    mineru_parse_method: registered
      ? rawValue.mineru_parse_method
      : normalizeOptionalString(rawValue.mineru_parse_method) ||
        baseValue.mineru_parse_method,
    mineru_formula_enable: registered
      ? rawValue.mineru_formula_enable
      : normalizeBoolean(
          rawValue.mineru_formula_enable,
          baseValue.mineru_formula_enable,
        ),
    mineru_table_enable: registered
      ? rawValue.mineru_table_enable
      : normalizeBoolean(
          rawValue.mineru_table_enable,
          baseValue.mineru_table_enable,
        ),
    mineru_lang: registered
      ? rawValue.mineru_lang
      : normalizeOptionalString(rawValue.mineru_lang) ||
        normalizeOptionalString(rawValue.lang) ||
        baseValue.mineru_lang,
    paddleocr_parse_method: registered
      ? rawValue.paddleocr_parse_method
      : normalizeOptionalString(rawValue.paddleocr_parse_method) ||
        baseValue.paddleocr_parse_method,
    docling_parse_method:
      normalizeOptionalString(rawValue.docling_parse_method) ||
      baseValue.docling_parse_method,
  }
}

export function normalizeParserSetupsForStore(value: unknown) {
  if (Array.isArray(value)) {
    return value.map((item) => normalizeParserSetup(item))
  }

  if (value && typeof value === 'object') {
    return parserFileTypeOrder
      .filter((fileType) => fileType in (value as Record<string, unknown>))
      .map((fileType) =>
        normalizeParserSetup(
          (value as Record<string, unknown>)[fileType],
          fileType,
        ),
      )
  }

  return getDefaultVisibleParserSetups()
}

export function serializeParserSetupsForDsl(value: unknown) {
  return normalizeParserSetupsForStore(value).reduce<
    Record<string, ParserSetupValue>
  >((acc, item) => {
    if (!item.fileFormat) {
      return acc
    }

    const commonSetup = buildCommonSerializedSetup(item)
    const normalizedPreprocess = normalizeParserPreprocess(
      item.fileFormat,
      item.preprocess,
    )
    let nextSetup: ParserSetupValue = commonSetup

    switch (item.fileFormat) {
      case ParserFileType.PDF: {
        const selected =
          item.pdfModel && item.pdfModel.id === item.parse_method
            ? item.pdfModel.provider
            : item.parse_method
        nextSetup = {
          ...commonSetup,
          preprocess: normalizedPreprocess,
          parse_method: item.parse_method,
          enable_multi_column: isParserMethodEqual(
            item.parse_method,
            ParserParseMethod.DeepDOC,
          )
            ? normalizeBoolean(item.enable_multi_column, undefined)
            : undefined,
          lang:
            isParserMethodFromProvider(selected, 'MinerU') ||
            isParserMethodEqual(selected, 'mineru')
              ? item.mineru_lang || item.lang
              : item.lang,
        }
        if (
          isParserMethodEqual(item.parse_method, ParserParseMethod.TCADPParser)
        ) {
          nextSetup.table_result_type = item.table_result_type
          nextSetup.markdown_image_response_type =
            item.markdown_image_response_type
        }
        for (const [provider, fields] of Object.entries(pdfProviderFields)) {
          if (
            !isPdfModelId(selected) &&
            !isParserMethodEqual(selected, provider) &&
            !isParserMethodFromProvider(selected, provider)
          )
            continue
          const keys = Object.keys(fields) as (keyof ParserSetupValue)[]
          Object.assign(
            nextSetup,
            Object.fromEntries(keys.map((key) => [key, item[key]])),
          )
        }
        if (isParserMethodEqual(item.parse_method, ParserParseMethod.Docling)) {
          nextSetup.docling_parse_method = item.docling_parse_method
        }
        break
      }
      case ParserFileType.Spreadsheet:
      case ParserFileType.Slides:
        nextSetup = {
          ...commonSetup,
          preprocess: normalizedPreprocess,
          parse_method: item.parse_method,
        }
        if (
          isParserMethodEqual(item.parse_method, ParserParseMethod.TCADPParser)
        ) {
          nextSetup.table_result_type = item.table_result_type
          nextSetup.markdown_image_response_type =
            item.markdown_image_response_type
        }
        break
      case ParserFileType.Doc:
      case ParserFileType.Docx:
      case ParserFileType.TextMarkdown:
      case ParserFileType.TextCode:
        nextSetup = {
          ...commonSetup,
          preprocess: normalizedPreprocess,
        }
        break
      case ParserFileType.Image:
        nextSetup = {
          ...commonSetup,
          parse_method: item.parse_method,
          lang: item.lang,
          system_prompt: item.system_prompt,
        }
        break
      case ParserFileType.Email:
        nextSetup = {
          ...commonSetup,
          fields: normalizeStringArray(item.fields),
        }
        break
      case ParserFileType.Audio:
        nextSetup = {
          ...commonSetup,
          llm_id: item.llm_id,
        }
        break
      case ParserFileType.Video:
        nextSetup = {
          ...commonSetup,
          llm_id: item.llm_id,
          prompt: item.prompt,
        }
        break
      default:
        break
    }

    if (supportsParserMediaFlattening(item.fileFormat)) {
      nextSetup.flatten_media_to_text =
        normalizeBoolean(item.flatten_media_to_text, false) ?? false
    }

    if (item.fileFormat === ParserFileType.Spreadsheet) {
      nextSetup.column_mode = item.column_mode
      nextSetup.column_names = item.column_names
      nextSetup.column_roles = item.column_roles
    }
    const serialized: ParserSetupValue = stripUndefined({
      ...nextSetup,
      ...normalizeParserCleanup(item.fileFormat, item),
    })
    // An empty selection explicitly clears a saved subset. Generic cleanup
    // would omit it from a sparse dataset or document patch.
    if (item.fileFormat === ParserFileType.PDF) serialized.pages = item.pages
    acc[item.fileFormat] = serialized
    return acc
  }, {})
}

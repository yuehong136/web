// Only per-document parsing options are editable. Provider credentials and
// connection settings never belong in an executable graph.
export const pdfProviderFields = {
  MinerU: {
    mineru_parse_method: 'text',
    mineru_formula_enable: 'flag',
    mineru_table_enable: 'flag',
    mineru_lang: 'text',
    mineru_llm_name: 'text',
    mineru_backend: 'text',
    mineru_timeout_seconds: 'timeout',
  },
  PaddleOCR: {
    paddleocr_parse_method: 'text',
    paddleocr_llm_name: 'text',
    paddleocr_algorithm: 'text',
  },
  OpenDataLoader: {
    hybrid: 'text',
    image_output: 'text',
    sanitize: 'flag',
    opendataloader_timeout: 'timeout',
  },
  SoMark: {
    somark_image_format: 'text',
    somark_formula_format: 'text',
    somark_table_format: 'text',
    somark_cs_format: 'text',
    somark_enable_text_cross_page: 'flag',
    somark_enable_table_cross_page: 'flag',
    somark_enable_title_level_recognition: 'flag',
    somark_enable_inline_image: 'flag',
    somark_enable_table_image: 'flag',
    somark_enable_image_understanding: 'flag',
    somark_keep_header_footer: 'flag',
  },
} as const

import { z } from 'zod'

// Only per-document parsing options are editable. Provider credentials and
// connection settings never belong in an executable graph.
export const pdfProviderFields = {
  MinerU: {
    mineru_parse_method: z.string().optional(),
    mineru_formula_enable: z.boolean().optional(),
    mineru_table_enable: z.boolean().optional(),
    mineru_lang: z.string().optional(),
    mineru_llm_name: z.string().optional(),
    mineru_backend: z.string().optional(),
    mineru_timeout_seconds: z.number().positive().optional(),
  },
  PaddleOCR: {
    paddleocr_parse_method: z.string().optional(),
    paddleocr_llm_name: z.string().optional(),
    paddleocr_algorithm: z.string().optional(),
  },
  OpenDataLoader: {
    hybrid: z.string().optional(),
    image_output: z.string().optional(),
    sanitize: z.boolean().optional(),
    opendataloader_timeout: z.number().positive().optional(),
  },
  SoMark: {
    somark_image_format: z.string().optional(),
    somark_formula_format: z.string().optional(),
    somark_table_format: z.string().optional(),
    somark_cs_format: z.string().optional(),
    somark_enable_text_cross_page: z.boolean().optional(),
    somark_enable_table_cross_page: z.boolean().optional(),
    somark_enable_title_level_recognition: z.boolean().optional(),
    somark_enable_inline_image: z.boolean().optional(),
    somark_enable_table_image: z.boolean().optional(),
    somark_enable_image_understanding: z.boolean().optional(),
    somark_keep_header_footer: z.boolean().optional(),
  },
}

export const parserSchema = z.object({
  setups: z
    .array(
      z.object({
        fileFormat: z.string().optional(),
        suffix: z.array(z.string()).optional(),
        preprocess: z.array(z.string()).optional(),
        output_format: z.string().optional(),
        remove_header_footer: z.boolean().optional(),
        enable_multi_column: z.boolean().optional(),
        remove_toc: z.boolean().optional(),
        flatten_media_to_text: z.boolean().optional(),
        parse_method: z.string().optional(),
        layout_recognizer: z.string().optional(),
        column_mode: z.string().optional(),
        column_names: z.array(z.string()).optional(),
        column_roles: z.record(z.string(), z.string()).optional(),
        lang: z.string().optional(),
        fields: z.array(z.string()).optional(),
        llm_id: z.string().optional(),
        system_prompt: z.string().optional(),
        prompt: z.string().optional(),
        table_result_type: z.string().optional(),
        markdown_image_response_type: z.string().optional(),
        ...pdfProviderFields.MinerU,
        ...pdfProviderFields.PaddleOCR,
        ...pdfProviderFields.OpenDataLoader,
        ...pdfProviderFields.SoMark,
        docling_parse_method: z.string().optional(),
      }),
    )
    .optional(),
  outputs: z.record(z.string(), z.any()).optional(),
})

export type ParserFormValues = z.input<typeof parserSchema>
export type ParserSetupFormValue = NonNullable<
  ParserFormValues['setups']
>[number]

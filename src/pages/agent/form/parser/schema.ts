import { z } from 'zod'
import { allPdfPages, pdfMethod, uploadsWholePdf } from './pdf-pages'
import { pdfProviderFields } from './pdf-provider-fields'

const validators = {
  text: z.string().optional(),
  flag: z.boolean().optional(),
  timeout: z.number().positive().optional(),
}

function providerSchema<T extends Record<string, keyof typeof validators>>(
  fields: T,
) {
  return Object.fromEntries(
    Object.entries(fields).map(([name, kind]) => [name, validators[kind]]),
  ) as { [K in keyof T]: (typeof validators)[T[K]] }
}

export const pdfPageRange = z
  .tuple([z.number().int().positive(), z.number().int().positive()])
  .refine(([first, last]) => first <= last)
export type PdfPageRange = z.infer<typeof pdfPageRange>

export function hasCustomPdfPages(pages: PdfPageRange[] | undefined) {
  return (
    !!pages?.length &&
    !(
      pages.length === 1 &&
      pages[0]?.[0] === 1 &&
      pages[0]?.[1] === allPdfPages
    )
  )
}

export const parserSchema = z.object({
  setups: z
    .array(
      z
        .object({
          fileFormat: z.string().optional(),
          suffix: z.array(z.string()).optional(),
          preprocess: z.array(z.string()).optional(),
          output_format: z.string().optional(),
          remove_header_footer: z.boolean().optional(),
          enable_multi_column: z.boolean().optional(),
          remove_toc: z.boolean().optional(),
          flatten_media_to_text: z.boolean().optional(),
          pages: z.array(pdfPageRange).optional(),
          parse_method: z.string().optional(),
          layout_recognizer: z.string().optional(),
          // Form-only lookup. A changed picker ID invalidates this hint.
          pdfModel: z
            .object({ id: z.string(), provider: z.string() })
            .optional(),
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
          ...providerSchema(pdfProviderFields.MinerU),
          ...providerSchema(pdfProviderFields.PaddleOCR),
          ...providerSchema(pdfProviderFields.OpenDataLoader),
          ...providerSchema(pdfProviderFields.SoMark),
          docling_parse_method: z.string().optional(),
        })
        .refine(
          (setup) =>
            setup.fileFormat !== 'pdf' ||
            !uploadsWholePdf(
              setup.pdfModel && setup.pdfModel.id === setup.parse_method
                ? setup.pdfModel.provider
                : pdfMethod(setup.parse_method, setup.layout_recognizer),
            ) ||
            !hasCustomPdfPages(setup.pages),
          { path: ['pages'] },
        ),
    )
    .optional(),
  outputs: z.record(z.string(), z.any()).optional(),
})

export type ParserFormValues = z.input<typeof parserSchema>
export type ParserSetupFormValue = NonNullable<
  ParserFormValues['setups']
>[number]

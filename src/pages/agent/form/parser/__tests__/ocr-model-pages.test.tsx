import { expect, it } from 'vitest'
import { serializeParserFormForDsl } from '../families'
import { parserSchema } from '../schema'

it('keeps registered PDF options scoped to the selected model and rejects partial uploads', () => {
  const id = '3'.repeat(32)
  const pdf = {
    fileFormat: 'pdf',
    parse_method: id,
    pdfModel: { id, provider: 'OpenDataLoader' },
    hybrid: 'local',
    sanitize: false,
    mineru_backend: 'unused',
  }
  const save = (method: string, pages: number[][]) =>
    parserSchema.safeParse({
      setups: [{ ...pdf, parse_method: method, pages }],
    })
  expect(save(id, [[2, 2]]).success).toBe(false)
  expect(save('4'.repeat(32), [[2, 2]]).success).toBe(true)
  const parsed = save(id, [[1, 100000]])
  expect(parsed.success).toBe(true)
  const saved = serializeParserFormForDsl(parsed.data)
  expect(saved).toMatchObject({
    pdf: { parse_method: id, sanitize: false, hybrid: 'local' },
  })
  expect(saved).not.toHaveProperty('pdf.pdfModel')
  expect(saved).not.toHaveProperty('pdf.mineru_backend')
  const local = serializeParserFormForDsl({
    pdf: { ...pdf, parse_method: 'deepdoc' },
  })
  expect(local).not.toHaveProperty('pdf.hybrid')
})

import { z } from 'zod'

const list = z.array(z.string().trim().min(1))
export const queritListFields = [
  'site_include',
  'site_exclude',
  'country_include',
  'language_include',
] as const
export type QueritListField = (typeof queritListFields)[number]

const settings = z.object({
  api_key: z.string().trim(),
  count: z.number().int().positive().max(2147483647),
  chunks_per_doc: z.number().int().min(1).max(3).nullable(),
  time_range: z
    .string()
    .trim()
    .regex(/^(?:[dwmy][1-9][0-9]*|\d{4}-\d{2}-\d{2}to\d{4}-\d{2}-\d{2})?$/),
  site_include: list,
  site_exclude: list,
  country_include: list,
  language_include: list,
})
const nodeSettings = settings.extend({
  query: z.string().trim().min(1),
  outputs: z.record(z.string(), z.unknown()),
})

export type QueritValues = z.infer<typeof settings> &
  Partial<Pick<z.infer<typeof nodeSettings>, 'query' | 'outputs'>>

export function parseQueritSettings(values: unknown, asTool: boolean) {
  return (asTool ? settings : nodeSettings).safeParse(values)
}

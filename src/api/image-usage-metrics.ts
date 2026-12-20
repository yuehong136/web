import { z } from 'zod'

const count = z.number().int().nonnegative().safe()
const amount = z.number().nonnegative()
const estimate = z
  .object({
    requests: count.positive(),
    cost_usd: amount.nullable(),
    cost_cny: amount,
    input_cny: amount,
    output_cny: amount,
  })
  .refine(
    (value) =>
      Math.abs(value.input_cny + value.output_cny - value.cost_cny) < 0.005,
  )

// A public reference covers only successful calls with no price at generation time.
export const imageUsageMetrics = z
  .object({
    requests: count,
    successful: count,
    generated_images: count,
    unknown_costs: count,
    cost_usd: amount.nullable(),
    estimate: estimate.optional(),
  })
  .refine(
    (value) =>
      value.successful <= value.requests &&
      value.unknown_costs <= value.requests &&
      (value.cost_usd === null) === (value.unknown_costs === value.requests) &&
      (value.estimate?.requests ?? 0) <=
        Math.min(value.successful, value.unknown_costs),
  )

export type ImageUsageMetrics = z.infer<typeof imageUsageMetrics>

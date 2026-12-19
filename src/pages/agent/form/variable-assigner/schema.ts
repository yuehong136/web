import { z } from 'zod'
import {
  VariableAssignerLogicalOperator,
  VariableAssignerLogicalArrayOperator,
} from '../../constant'
export function needsParameter(operator?: string) {
  return !(
    [
      VariableAssignerLogicalOperator.Clear,
      VariableAssignerLogicalArrayOperator.RemoveFirst,
      VariableAssignerLogicalArrayOperator.RemoveLast,
    ] as string[]
  ).includes(operator || '')
}

export const variableAssignerSchema = z.object({
  variables: z
    .array(
      z
        .object({
          variable: z.string().optional(),
          operator: z.string().optional(),
          parameter: z
            .union([
              z.string(),
              z.number(),
              z.boolean(),
              z.array(z.unknown()),
              z.record(z.string(), z.unknown()),
            ])
            .nullish(),
        })
        .refine(
          ({ operator, parameter }) =>
            !needsParameter(operator) || parameter != null,
          { path: ['parameter'] },
        ),
    )
    .optional(),
  outputs: z.record(z.string(), z.any()).optional(),
})

import { z } from 'zod'

const exeSqlBaseSchema = z.object({
  db_type: z.string().min(1, 'Database type is required'),
  database: z.string().min(1, 'Database is required'),
  username: z.string().min(1, 'Username is required'),
  host: z.string().min(1, 'Host is required'),
  port: z.number().int().min(1).max(65535),
  password: z.string().optional().or(z.literal('')),
  max_records: z.number().int().min(1).max(10000),
})

export const exeSqlSchema = exeSqlBaseSchema
  .extend({
    sql: z.string().optional(),
    outputs: z.record(z.string(), z.any()).optional(),
  })
  .superRefine((value, ctx) => {
    if (
      value.db_type !== 'trino' &&
      !(value.password && value.password.trim().length > 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Password is required',
        path: ['password'],
      })
    }
  })

export type ExeSqlFormValues = z.infer<typeof exeSqlSchema>

// TestDBConnectRequest accepts only connection details. Never send the
// query template or sample output when the user tests the connection.
export function databaseConnectionPayload({
  db_type,
  database,
  username,
  host,
  port,
  password = '',
}: ExeSqlFormValues) {
  return { db_type, database, username, host, port, password }
}

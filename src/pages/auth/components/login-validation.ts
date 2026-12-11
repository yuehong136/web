import { zodResolver } from '@hookform/resolvers/zod'
import type { Resolver } from 'react-hook-form'
import { z } from 'zod'

export interface LoginFormData {
  email: string
  password: string
  remember?: boolean
}

export interface LoginValidationMessages {
  email: string
  password: string
}

/**
 * The sign-in form's rules. They live apart from the form so the schema
 * library loads when the form is first checked instead of with the page:
 * `login-form.tsx` imports this module on demand.
 */
export function loginResolver(
  messages: LoginValidationMessages,
): Resolver<LoginFormData> {
  return zodResolver(
    z.object({
      email: z.string().email(messages.email),
      password: z.string().min(4, messages.password),
      remember: z.boolean().optional(),
    }),
  )
}

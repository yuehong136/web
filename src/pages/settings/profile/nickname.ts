import { z } from 'zod'

export const NICKNAME_MAX_LENGTH = 100
export const NICKNAME_PATTERN = /^[\p{L}\p{N} ._'-]+$/u

/** Matches the API: ECMAScript trim, Unicode code points, no normalization. */
export const nicknameSchema = z
  .string()
  .trim()
  .min(1, { message: 'common.nicknameValidation.nameRequired' })
  .refine((value) => Array.from(value).length <= NICKNAME_MAX_LENGTH, {
    message: 'common.nicknameValidation.nameMaxLength',
  })
  .regex(NICKNAME_PATTERN, {
    message: 'common.nicknameValidation.nameInvalidCharacters',
  })

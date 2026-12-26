import { createCommand } from 'lexical'

export const ProgrammaticTag = 'programmatic'

/** Replaces the whole prompt as one edit that can be undone. */
export const REPLACE_PROMPT_COMMAND = createCommand<string>('REPLACE_PROMPT')

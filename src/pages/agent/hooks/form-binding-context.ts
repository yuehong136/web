import { createContext } from 'react'

export interface OperatorDraft {
  initial: Record<string, unknown>
  read: () => Record<string, unknown>
  validate: () => Promise<boolean>
}

export interface FormBindingValue {
  nodeId: string
  formData?: Record<string, unknown>
  path?: (string | number)[]
  /** A detached editor checks and reads its own form, without writing to the canvas. */
  registerDraft?: (draft: OperatorDraft | null) => void
}

export const FormBindingContext = createContext<FormBindingValue | null>(null)

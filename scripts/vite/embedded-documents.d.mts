import type { Plugin } from 'vite'

export const EMBEDDED_DOCUMENTS: Readonly<Record<string, string>>
export function documentInputs(projectDir: string): Record<string, string>
export function embeddedDocumentsPlugin(): Plugin

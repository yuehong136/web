import { createContext, useContext } from 'react'
import { MineruLanguageOptions } from '@/lib/knowledge/parser-options'

/** Document adapters opt in; knowledge-base forms retain their existing units and ranges. */
export const ParserFieldScope = createContext<'dataset' | 'document'>('dataset')
export const useDocumentParserFields = () =>
  useContext(ParserFieldScope) === 'document'

export function documentOverlapFraction(value: number): number {
  return value > 0 && value < 1 ? value : value / 100
}

const documentLanguageOptions = [
  ...MineruLanguageOptions,
  { value: 'Bulgarian' },
  { value: 'Turkish' },
]

export function mineruLanguageOptions(documentScope: boolean) {
  return documentScope ? documentLanguageOptions : MineruLanguageOptions
}

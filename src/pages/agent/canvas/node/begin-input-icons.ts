import {
  AlignLeft,
  Braces,
  Hash,
  ListChecks,
  Paperclip,
  ToggleLeft,
  Type,
} from 'lucide-react'
import { BeginQueryType } from '../../constant'

const BeginInputIconMap = {
  [BeginQueryType.Line]: Type,
  [BeginQueryType.Paragraph]: AlignLeft,
  [BeginQueryType.Options]: ListChecks,
  [BeginQueryType.File]: Paperclip,
  [BeginQueryType.Integer]: Hash,
  [BeginQueryType.Boolean]: ToggleLeft,
  [BeginQueryType.Object]: Braces,
} as const

export function beginInputIcon(type: string) {
  return Object.hasOwn(BeginInputIconMap, type)
    ? BeginInputIconMap[type as BeginQueryType]
    : Type
}

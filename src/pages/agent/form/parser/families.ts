import {
  normalizeParserSetupsForStore,
  parserFileTypeOrder,
  parserOutputs,
  serializeParserSetupsForDsl,
} from './utils'

type Form = Record<string, unknown>

function isRecord(value: unknown): value is Form {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

// Older executable nodes group the families under setups. Only editor
// cards use arrays. A direct family replaces the entire legacy entry.
function splitFamilies(form: Form) {
  const rest = { ...form }
  delete rest.setups
  const entries = isRecord(form.setups) ? { ...form.setups } : {}
  for (const family of parserFileTypeOrder) {
    if (family in form) {
      entries[family] = form[family]
      delete rest[family]
    }
  }
  for (const [key, value] of Object.entries(entries)) {
    if (!parserFileTypeOrder.some((family) => family === key)) {
      rest[key] = value
      delete entries[key]
    }
  }
  return { rest, entries }
}

export function restoreParserForm(
  graph: Form | undefined,
  component: Form = {},
): Form {
  if (!Array.isArray(graph?.setups)) return { ...component, ...graph }
  const { rest, entries } = splitFamilies(component)
  const setups = graph.setups.map((item: Form) => {
    if (!item || typeof item.fileFormat !== 'string') return item
    const saved = entries[item.fileFormat]
    delete entries[item.fileFormat]
    return isRecord(saved) ? { ...saved, ...item } : item
  })
  for (const [fileFormat, value] of Object.entries(entries)) {
    if (isRecord(value)) setups.push({ ...value, fileFormat })
  }
  return { ...rest, ...graph, setups }
}

export function normalizeParserFormForStore(form: Form = {}) {
  const { rest, entries } = splitFamilies(form)
  const selected = Object.keys(entries).length ? entries : form.setups
  return {
    ...rest,
    outputs: parserOutputs,
    setups: normalizeParserSetupsForStore(selected),
  }
}

export function serializeParserFormForDsl(form: Form = {}) {
  const { setups, ...rest } = normalizeParserFormForStore(form)
  return { ...rest, ...serializeParserSetupsForDsl(setups) }
}

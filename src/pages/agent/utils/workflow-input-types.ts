export function isRetiredWorkflowInputType(type: unknown) {
  return (
    typeof type === 'string' &&
    type.replace(/[\s_-]+/g, '').toLowerCase() === 'persondata'
  )
}

export function jsonInputText(value: unknown) {
  if (value == null) return ''
  return typeof value === 'string' ? value : JSON.stringify(value)
}

// A workflow object input accepts arrays too. Webhook schema types remain distinct.
export function parseJsonInput(text: unknown, optional = false) {
  if (typeof text !== 'string') return undefined
  if (!text.trim() && optional) return ''
  try {
    const value: unknown = JSON.parse(text)
    if (value !== null && typeof value === 'object') return value
  } catch {
    // Keep the invalid draft editable until it passes validation.
  }
  return undefined
}

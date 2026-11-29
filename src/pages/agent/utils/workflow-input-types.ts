export function isRetiredWorkflowInputType(type: unknown) {
  return (
    typeof type === 'string' &&
    type.replace(/[\s_-]+/g, '').toLowerCase() === 'persondata'
  )
}

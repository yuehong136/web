// An interrupted POST might already have created a paid job. Only a confirmed response releases that key.
export function createSubmissionIds<Draft>() {
  const pending = new Map<string, string>()
  return {
    request(draft: Draft) {
      const identity = JSON.stringify(draft)
      const request_id =
        pending.get(identity) ??
        Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
          byte.toString(16).padStart(2, '0'),
        ).join('')
      pending.set(identity, request_id)
      return request_id
    },
    confirm(draft: Draft) {
      pending.delete(JSON.stringify(draft))
    },
  }
}

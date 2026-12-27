/** Shared files can themselves be JSON, so keep successful responses binary. */
export function fetchSharedAgentAttachment({
  agentId,
  sessionId,
  docId,
  betaToken,
  filename,
  extension,
}: {
  agentId: string
  sessionId: string
  docId: string
  betaToken: string
  filename: string
  extension: string
}) {
  const params = new URLSearchParams({
    agent_id: agentId,
    session_id: sessionId,
    ext: extension,
    filename,
  })
  return fetch(
    '/api/v1/agents/attachments/' +
      encodeURIComponent(docId) +
      '/download?' +
      params.toString(),
    {
      credentials: 'omit',
      redirect: 'error',
      headers: { Authorization: 'Bearer ' + betaToken },
    },
  )
}

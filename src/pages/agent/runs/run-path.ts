/** Where the runs of an agent are, and one of them. */
export const runPath = (agentId: string, runId?: string) => {
  const root = `/agent/${encodeURIComponent(agentId)}/runs`
  return runId ? `${root}/${encodeURIComponent(runId)}` : root
}

import { runsAPI } from '@/api/runs'
import { RunCommand } from './command'
import type { SubmitInteraction, Waiting } from './contract.generated'
import { RunFollower } from './follower'

/**
 * The five operations of the client contract (docs/client-platform).
 *
 * What changes something returns a command. It can be sent again until its
 * outcome is known, and that never does the work twice.
 */
export const runClient = {
  /** Every run stands on its own, so its history is always empty. */
  createRun(agentId: string, revision: string, text: string): RunCommand {
    const binding = {
      operation: 'message',
      history_revision: 0,
      target: {
        type: 'multirag.canvas',
        mode: 'published',
        id: agentId,
        revision,
      },
    } as const
    return new RunCommand('', binding, {
      ...binding,
      input: { parts: [{ type: 'text', text }] },
    })
  },

  getRun: runsAPI.get,

  subscribe: (runId: string): RunFollower => new RunFollower(runId),

  cancelRun: (runId: string): RunCommand =>
    new RunCommand(
      `/${runId}:cancel`,
      { operation: 'cancel', run_id: runId },
      { reason_code: 'user_requested' },
    ),

  submitInteraction(
    runId: string,
    { interaction_id, revision }: Waiting,
    response: SubmitInteraction['response'],
  ): RunCommand {
    return new RunCommand(
      `/${runId}/interactions`,
      { operation: 'interaction', run_id: runId, interaction_id, revision },
      { interaction_id, revision, response },
    )
  },
}

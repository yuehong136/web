import type { SandboxSchema, SandboxValue } from './types'

export type SandboxReceipt =
  | {
      status: 'unverified'
      reason: 'incomplete' | 'requestFailed' | 'cleanupFailed'
    }
  | {
      status: 'passed' | 'failed'
      exitCode: number
      seconds: number
      missingMarker: boolean
      stdout: string
      stderr: string
      withheld: boolean
    }

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

// The fixed Python probe never prints credentials. Withhold an affected
// stream in full, including multiline keys and surrounding context.
const credential =
  /\b(?:bearer|basic)\s+\S+|-----BEGIN [\w ]*PRIVATE KEY|\b(?:sk-|e2b_sk_|LTAI|AKIA)[\w-]{8,}|\beyJ[\w-]+\.[\w-]+\.[\w-]+|\b[a-z][\w+.-]{1,15}:\/\/[^\s/]+@/i
const sensitiveAssignment =
  /(?:password|passwd|passphrase|secret|token|authorization|credential|cookie|signature|session[-_ ]?id|api[-_ ]?key|private[-_ ]?key|access[-_ ]?key(?:[-_ ]?id)?|[?&](?:sig|key)|config|密钥|密码|令牌)["']?\s*[:=]/i
const sensitiveField =
  /password|passphrase|secret|token|key|username|host|endpoint|work_dir|account_id/i

/** Project the admin response before it reaches the mutation cache, DOM or clipboard. */
export function sandboxReceipt(
  input: unknown,
  submitted: Record<string, SandboxValue>,
  schema: SandboxSchema,
): SandboxReceipt {
  const incomplete = { status: 'unverified', reason: 'incomplete' } as const
  // Some admin services only echo { connected, config }. Neither is proof
  // that a process ran. Never surface the echoed configuration or message.
  if (
    !isObject(input) ||
    'config' in input ||
    typeof input.success !== 'boolean' ||
    !isObject(input.details)
  )
    return incomplete

  const {
    exit_code: exitCode,
    execution_time: seconds,
    stdout,
    stderr,
  } = input.details
  if (
    typeof exitCode !== 'number' ||
    !Number.isSafeInteger(exitCode) ||
    typeof seconds !== 'number' ||
    !Number.isFinite(seconds) ||
    seconds < 0 ||
    typeof stdout !== 'string' ||
    typeof stderr !== 'string'
  )
    return incomplete
  const privateValues = Object.entries(submitted).flatMap(([key, value]) =>
    typeof value === 'string' &&
    (schema[key]?.secret || sensitiveField.test(key))
      ? value
          .split(/\r?\n/)
          .map((part) => part.trim())
          .filter(Boolean)
      : [],
  )
  const hide = (output: string) =>
    credential.test(output) ||
    sensitiveAssignment.test(output) ||
    privateValues.some((value) => output.includes(value))
  const hideStdout = hide(stdout)
  const hideStderr = hide(stderr)
  // A traceback or JSON payload can mention the marker without printing it.
  const missingMarker =
    exitCode === 0 && !/^[ \t]*TEST_PASSED[ \t]*$/m.test(stdout)
  return {
    status:
      input.success && exitCode === 0 && !missingMarker ? 'passed' : 'failed',
    exitCode,
    seconds,
    missingMarker,
    stdout: hideStdout ? '' : stdout,
    stderr: hideStderr ? '' : stderr,
    withheld: hideStdout || hideStderr,
  }
}

export function sandboxRequestFailure(error: unknown): SandboxReceipt {
  // This specific admin failure requires checking cleanup before retrying.
  const cleanup =
    error instanceof Error &&
    error.message ===
      'Sandbox test cleanup failed; inspect the provider before retrying.'
  return {
    status: 'unverified',
    reason: cleanup ? 'cleanupFailed' : 'requestFailed',
  }
}

import { downloadJsonFile } from '@/lib/download'
import type { AgentDsl } from '@/types/agent'
import { buildPortableDsl, type Snapshot } from '../version-dialog/snapshot'
import { exportDsl } from './dsl-bridge'

export function downloadDsl(
  source: { dsl: AgentDsl } | { snapshot: Snapshot },
  filename: string,
) {
  const content =
    'snapshot' in source
      ? buildPortableDsl(source.snapshot)
      : exportDsl(source.dsl)
  downloadJsonFile(content, filename)
}

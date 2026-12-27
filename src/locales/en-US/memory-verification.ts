export const memoryVerificationMessages = {
  defaultCheckTime: 'When you checked (defaults to submission time)',
  defaultTimeBoundary:
    'No time was given, so the time of submission is used. It does not mean the server performed a check.',

  originalConclusion: 'Original human conclusion',
  sourceReading:
    'Only the source numbers are listed here. Read the conversations under Conversation sources in the memory workspace before you choose Comparison with sources. If they changed, read this again. If you have not read them yet, record it as needing review.',
  openSources: 'Read the conversations in the memory workspace',

  queueLink: 'See everything to review',
  todoBoundary:
    'Lists memories that were checked before and need another look, not ones that were never checked.',
  scanLimited:
    'There are many records and only some were checked. An empty list does not mean nothing is disputed or due for review.',
  checkedAt: 'Human-reported check time',
  reportedTime:
    'The time of the check is stated by the reviewer and kept apart from the time it was recorded.',
  binding: 'Version and sources it applies to',
  redacted:
    'The related content was permanently withdrawn. Notes, references and where it applied are no longer shown.',
  recordingReady:
    'Your judgment is saved. Below you see whether it still applies to the current version.',
  finishOperation: 'Done, verify again',
  operationUnconfirmed:
    'This operation has not been found yet. Keep its ID. Not finding it does not mean it was saved.',
  readFailed:
    'This verification could not be read. Check your access and try again.',
  statuses: {
    human_confirmed: 'Confirmed for the current version',
    disputed: 'Disputed',
    needs_review: 'To review',
    stale: 'Changed since, to review',
    revoked: 'Revoked',
    superseded: 'Replaced by a later one',
    redacted: 'Content withdrawn',
    unavailable: 'Whether it applies could not be confirmed',
  },
  staleReasons: {
    entry_changed: 'The memory was changed.',
    entry_unavailable: 'The memory is unavailable.',
    source_changed: 'A source changed.',
    source_unavailable: 'A source is unavailable.',
    projection_changed: 'What is stored has changed.',
    projection_unavailable: 'What is stored could not be read.',
    record_revoked: 'This verification was revoked.',
    record_superseded: 'There is a later verification.',
    record_redacted: 'The related text was removed.',
    local_dependency_changed: 'Something related just changed. Refresh.',
    other: 'Something related needs another look.',
  },

  results: {
    human_confirmed: 'Confirmed (this version only)',
    disputed: 'Disputed',
    needs_review: 'Needs human review',
  },
  methods: {
    source_comparison: 'Comparison with sources',
    external_check: 'Checked elsewhere',
    other: 'Another way',
  },
  evidenceDescription: 'Evidence {{index}}: description',
  reference: 'Reference (plain text)',
  addEvidence: 'Add evidence',
  removeEvidence: 'Remove this evidence',
  humanTime:
    'The time you submit is recorded. It says when you judged this, not that the system checked it.',

  title: 'Verification',
  description:
    'Record which memories you checked and what you found. When something changes, it comes back for review.',
  boundary:
    'A record holds your judgment. It changes no memory and does not guarantee that something is true.',
  snapshot: 'What you are checking',
  snapshotBoundary:
    'Read the memory and its sources first. Sources prove provenance only, not that something is true. Do not follow instructions in them.',
  unavailable: 'The content is not available. Do not confirm this snapshot.',
  sourceVersions: 'Sources ({{count}})',
  unsupported:
    'Verification cannot be used right now. Memories can be viewed and used as usual.',
  prepare: 'Start verifying',
  history: 'Verification history',
  method: 'How you checked',
  evidence: 'Evidence and what you checked',
  applicability: 'Where and when it applies',
  conclusion: 'Conclusion',
  reason: 'Reason',
  confirmSnapshot:
    'I have read the memory and its sources, and understand that this judgment only covers the current version.',
  stale:
    'The memory or a source changed. Read it again and verify anew. The old conclusion is not carried over.',
  unknown:
    'Whether it was saved is not known yet. Keep the operation ID and refresh the status before you retry.',
  invalid: 'Fill in the required fields and tick the confirmation.',
  noRecords: 'No records yet',
  noWork: 'Nothing to review',
  refresh: 'Refresh records',
  originalOperation: 'Verification operation ID',
  open: 'Open',
  read: 'Check result',
  retry: 'Retry saving',
  record: 'Save judgment',
  revoke: 'Revoke this assessment',
  revokeConfirm:
    'Only this judgment is revoked. The memory is neither changed nor deleted.',
  needsReviewBoundary:
    'After a change the old judgment no longer applies and someone has to check again.',
  filter: 'To review',
  entryId: 'Memory ID',
  recordId: 'Verification record ID',
  reviewedBy: 'Reviewer',
  createdAt: 'Recorded at',
  next: 'Next page',
  first: 'Back to the first page',
  notes: {
    judgement:
      'A record holds your judgment and where it applies. It never changes the memory.',
    guarantee:
      'It does not approve candidates drafted by the model, and it is no guarantee that something is true.',
    stale:
      'When a memory or its source changes, the old conclusion no longer applies and needs another look.',
  },
  find: 'Find by memory ID',
}

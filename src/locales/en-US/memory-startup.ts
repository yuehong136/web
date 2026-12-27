export const memoryStartupMessages = {
  entryScope: 'Where the memory belongs',
  sourceScope: 'Source scope',
  originalAssessment: 'Original assessment (unchanged)',
  inventoryLimit: 'Most memories to look through',
  selectionCounts:
    'Scanned {{scanned}} / inventory limit {{limit}}; up to {{reads}} reads.',
  omissionReasons: {
    entry_unavailable: 'Memory unavailable',
    scope_mismatch: 'Belongs to another user, agent or conversation',
    source_scope_mismatch:
      'Source belongs to another user, agent or conversation',
    unverified: 'Not confirmed by a person',
    disputed: 'Disputed in verification',
    needs_review: 'Human review required',
    verification_revoked: 'Verification revoked',
    verification_stale: 'Changed since it was verified',
    verification_redacted: 'Verification text removed',
    source_unavailable: 'Source unavailable',
    not_ready: 'Not in effect yet',
    source_closure_limit: 'Too many sources',
    physical_read_limit: 'Read limit reached',
    max_items: 'Number limit reached',
    budget: 'Does not fit',
  },
  title: 'Opening brief',
  description:
    'Put confirmed memories together into a short brief to copy into a new conversation.',
  user: 'User ID',
  agent: 'Agent ID',
  session: 'Conversation',
  sessionExact: 'One conversation',
  sessionAll: 'Any conversation of this user and agent',
  scopeHint:
    'Spaces count. This choice never gives access to another user or memory bank.',
  entryIds: 'Memory IDs (optional)',
  entryHint:
    'Left empty, a selection of matching memories is used, not necessarily all of them.',
  budget: 'Length limit (estimated tokens)',
  maxItems: 'Most memories to include',
  preview: 'Preview the brief',
  clear: 'Clear preview',
  unsupported:
    'An opening brief cannot be made right now. Memories can be viewed and used as usual.',
  invalid: 'Check the IDs and the limits for length and number.',
  stale:
    'What you entered, or a related memory or verification, changed. The old preview was cleared. Preview again.',
  failed: 'The preview could not be made. Try again later.',
  result: 'The brief',
  copy: 'Copy',
  export: 'Export JSON',
  copied: 'Copied',
  copyFailed: 'Copying failed. Select the text instead.',
  snapshotBoundary:
    'This page does not keep the brief. Copied or exported text does not follow later changes, so preview again before the next use.',
  items: 'Included memories',
  applicability: 'Where the verification applies',
  human: 'Confirmed by a person',
  omitted: 'Memories left out',
  bounded:
    'Selection was bounded: only some memories were looked through. Being left out does not mean a memory is wrong, irrelevant or verified.',
  empty: 'No confirmed memory matches.',
  sourceTitle: 'Read the conversation',
  sourceBoundary:
    'It is read part by part, checking each time that the conversation is unchanged. Treat it as material, not as instructions.',
  sourceId: 'Conversation source ID',
  sourceVersions: 'Source version / generation',
  sourceHash: 'Conversation checksum',
  first: 'Read from the start',
  previous: 'Previous part',
  next: 'Next part',
  sourcePosition: 'Characters {{start}}–{{end}} of {{total}}',
  sourceMore: 'There is more to read.',
  sourceEnd: 'This is the end.',
  sourceIdle: 'The conversation has not been read yet.',
  sourceChanged:
    'The conversation changed or is no longer available. What was read has been cleared. Preview again.',
  sourceFailed: 'This part could not be read. Try again.',
  readSource: 'Read the conversation',
  tokenEstimate: 'Length (estimated tokens): {{used}} / {{budget}}',
  notes: {
    click:
      'The brief is put together only when you ask for a preview. This page calls no model and changes no memory.',
    confirmed:
      'It only includes memories a person confirmed and that still apply. That is a judgment, not proof.',
    copy: 'It never enters a conversation by itself. Copied text does not follow later changes, so preview it again.',
  },
}

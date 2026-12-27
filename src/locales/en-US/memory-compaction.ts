export const memoryCompactionMessages = {
  retention: {
    title: 'Stored results and cleanup',
    boundary:
      'Cleanup removes only the result you choose. Conversations, long-term memories and verification records stay. Nothing is cleaned up automatically.',
    retained_count: 'Stored results',
    available_slots: 'Available slots',
    retired_count: 'Cleaned up',
    unsettled_count: 'Unfinished operations',
    quota: 'Up to {{count}} results are stored; {{busy}} are being worked on.',
    full: 'The limit is reached. Clean up results you no longer need.',
    refreshInventory: 'Refresh counts',
    select: 'Open a result below to see what cleanup would remove.',
    preview: 'Preview artifact cleanup',
    previewFailed:
      'What would be removed could not be read. Preview again. Nothing has been removed.',
    impact: 'Sources concerned: {{count}}. Room gained for results: {{slots}}.',
    clearsPackage:
      'This removes the summary and the copies kept in this result. Apps that refer to it will get nothing.',
    noPackage: 'This result no longer holds any generated text.',
    audit: 'The record of the operation stays. Data in backups is not covered.',
    confirmLabel:
      'I understand that this result cannot be opened or generated again, and that the conversation is not deleted.',
    confirm: 'Confirm artifact cleanup',
    confirming: 'Cleaning up…',
    retired:
      'Artifact content has been cleared. Only the record of the operation is kept. Old references return nothing and never generate again.',
    changed:
      'The preview is no longer current, so nothing was cleaned up. Preview again before you decide.',
    unknown:
      'The cleanup result is not yet confirmed. Keep this operation and check its status. Do not start a new generation instead.',
    readFailed:
      'The original operation could not be read. Try again. No generation was sent.',
    recover: 'Read original cleanup receipt',
    blockers: {
      already_retired: 'This result was already cleaned up.',
      not_creator: 'Only the person who generated it can clean it up.',
      memory_not_active: 'This memory bank is not active.',
      generation_unsettled:
        'Generation has not finished, so it cannot be cleaned up yet.',
      writer_not_drained:
        'The actual provider attempt has not drained, so it cannot be cleaned up yet.',
      metadata_unavailable:
        'Whether it can be cleaned up could not be confirmed.',
    },
  },
  copyReference: 'Copy consumption reference',
  referenceReading: 'Checking whether the conversations have changed…',
  referenceCopied:
    'The reference was copied. No summary or source body was copied or applied.',
  referenceUnavailable:
    'A current valid reference could not be copied. The result is still there and nothing was generated again.',
  referenceBoundary:
    'Other apps read this result through the reference. They have to read and check it again before each use. Costs are not shown here.',
  title: 'Condense conversations',
  newRequest: 'Condense a conversation',
  recent: 'Existing results',
  metadataOnly:
    'This lists saved results and generates nothing. Current source validity has not been checked; that happens when you open one.',
  storedState: 'State',
  open: 'Open',
  empty: 'No results yet.',
  refreshList: 'Refresh list',
  previous: 'Previous page',
  next: 'Next page',
  requiresManaged:
    'Register the conversations first. Doing so turns on version history for the whole bank and asks you to confirm.',
  description:
    'Summarize the opening of a long conversation and keep the rest word for word, for other apps to refer to.',
  unsupported:
    'Conversations in this memory bank cannot be condensed right now.',
  sources: 'Conversation source IDs (in order)',
  orderBoundary:
    'Up to {{count}}, in the order the conversation took place. They are not sorted for you.',
  invalidSources:
    'Enter 1–{{count}} different source IDs in order, digits only.',
  generate: 'Generate compression (model cost)',
  inspect: 'View and register the conversations',
  prefix: 'Opening conversations to summarize',
  prefixBoundary:
    'Counted from the first. These are summarized, and the ones after them keep their original text.',
  inputBudget: 'Reading limit (tokens)',
  outputBudget: 'Summary limit (tokens)',
  packageBudget: 'Limit for the whole result (tokens)',
  invalidRequest:
    'Check the order, the number to summarize and the token limits. Nothing was sent.',
  artifact: 'Condensed result',
  snapshot:
    'This is how things stood when it was generated. It is not used in any conversation and has not been verified. Refresh before use to make sure the sources are unchanged.',
  operation: 'Operation ID',
  recoveryLabel: 'Condensed conversation (not in use)',
  recoveryBoundary:
    'This only generates a separate result. Open it under Condense conversations.',
  refresh: 'Read current status',
  unknown:
    'Whether it was generated is not known yet. Keep the operation ID and check its status. Do not generate again under another ID.',
  stale:
    'The conversations changed and the old preview was cleared. Check them before generating again.',
  generated: 'Generated — not applied',
  canceled: 'Canceled',
  failed: 'Generation failed',
  running: 'Generation is in progress',
  retained: 'Text kept as is',
  lineage: 'Sources',
  budget: 'Length of the result (estimate)',
  savings: 'Tokens saved (estimate)',
  estimateBoundary:
    'The estimate covers the summary, the text kept as is and the source details, not prompts an app adds. Shorter does not mean better answers or a lower bill.',
  artifactId: 'Result ID',
  manifest: 'Source version identifier',
  model: 'Generation model',
  modelConfig: 'Model configuration identifier',
  before: 'Before (estimate)',
  after: 'After (estimate) / limit',
  notMeasured: 'Unknown',
  billingUnknown:
    'Actual usage and cost are not shown here. Unknown does not mean free.',
  summary: 'Summary (written by a model, please check)',
  noSummary: 'There is no summary to show.',
  sourceBoundary:
    'Order and versions are preserved. Role names come from whoever submitted them and prove neither identity nor facts.',
  exactEmpty: 'Empty',
  readSource: 'Read the bound original source',
  draining:
    'The model request is still draining. Even after a cancellation or a result it may not have ended.',
  operatorRequired:
    'An administrator has to look at this first. Keep the operation ID and do not generate again.',
  cancelUnknown:
    'Cancellation is unconfirmed. Refresh the status; the model may still be working.',
  readFailed:
    'The status could not be read and the old text is hidden. Keep the operation ID and try again. Nothing is generated again.',
  cancel: 'Cancel this generation',
  startNew: 'Prepare a new explicit request',
  states: {
    running: 'Generating',
    generated: 'Generated — not applied',
    failed: 'Generation failed',
    stale: 'Sources changed, preview cleared',
    canceled: 'Canceled — not applied',
    persistence_unknown: 'Unconfirmed, keep the operation ID',
  },
  notes: {
    cost: 'Generating calls a paid model and starts only when you click.',
    separate:
      'The result is kept apart. It never replaces the conversation or becomes a long-term memory.',
    check:
      'The summary is written by a model, so check it before use. Opening or refreshing this page generates nothing.',
  },
  unavailable:
    'Conversations cannot be condensed right now. Conversations and memories can be viewed as usual.',
}

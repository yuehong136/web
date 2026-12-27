export const memorySegmentMessages = {
  previewCoverageHint:
    'This is how things stood when you looked. Parts and batches are counted separately.',
  liveCoverageHint:
    'This is where things stand now. The numbers above are from when the plan was saved.',
  totalParts: 'Parts to analyze',
  analyzedParts: 'Parts analyzed',
  snapshotInputs:
    '{{selected}} chosen, {{included}} included, {{analyzed}} analyzed, {{deferred}} left for next time.',

  enable: 'Split long conversations',
  selectionHint:
    'A long conversation is analyzed in parts and counts as done only when all of them are. Candidates still need review and publication.',
  unavailable:
    'Splitting is not available for this memory bank. Choose whole conversations.',
  wholeMode: 'Whole conversations',
  segmentedMode: 'Split into parts',
  mode: 'How to analyze',
  fragmentBudget: 'Limit per part (tokens)',
  maxParts: 'Most parts per conversation',
  fragmentBudgetHint:
    'What is read also includes surrounding text and instructions.',
  previewBoundary:
    'The text is read in order to split it. No model is called and no task is created.',
  createBoundary:
    'Saving may read the conversations again to check them. It does not start the analysis.',
  fragment: 'Fragment {{number}} of {{total}}',
  core: 'Primary character range',
  read: 'Characters read, with context',
  range: '[{{start}}, {{end}})',
  offsetHint:
    'Numbers are positions in the conversation, counted in Unicode characters. Surrounding text may overlap; only the main range counts.',
  provenance: 'Where this part comes from',
  identity: 'Part identifier',
  wholeHash: 'Whole source hash',
  coreHash: 'Main range checksum',
  readHash: 'Read range checksum',
  splitter: 'Splitting method version',
  reviewBoundary:
    'Analyzing in parts can miss connections between them. It does not mean the content is true or published.',
  sourceBoundary:
    'When a conversation changes or is withdrawn, its earlier analysis no longer counts.',
  selectedFragments: 'Parts planned',
  sourceCoverage: 'Conversations processed',
  sourcesSelected: 'Chosen',
  sourcesCovered: 'Fully analyzed',
  sourcesPartial: 'Partly analyzed',
  sourcesBlocked: 'Blocked',
  partialHint:
    'Some parts are not analyzed yet, so the conversation does not count as done.',
  blockedSources: 'Conversations left for next time',
  reason: 'Reason',
  reasons: {
    segment_parts_limit: 'It needs more parts than the limit allows.',
    segment_plan_limit: 'One plan cannot hold all of its parts.',
    segment_source_size_limit: 'The conversation is too long to handle.',
    segment_context_budget:
      'The surrounding text or reference memories exceed the reading limit.',
    segment_no_fragment_fits: 'The reading limit is too small for any part.',
    input_budget: 'The complete input exceeds the child token budget.',
    unknown: 'Left for next time. Look at the task for the reason.',
  },
}

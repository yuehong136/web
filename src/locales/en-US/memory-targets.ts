export const memoryTargetMessages = {
  boundPreview:
    'This preview checks selected targets and source snapshots. Whole-source token fit is still not checked, so conversations that are too long may be left for next time.',
  boundSave:
    'Saving revalidates the selected snapshots. No model is called and no analysis starts.',
  restored:
    'Your earlier choice was restored. To change it, ask for suggestions again.',
  modes: {
    hybrid: 'By meaning and words',
    lexical: 'By words only',
  },
  omission: {
    not_ready: 'Not in effect yet',
    source_unavailable: 'Source unavailable',
    scope_mismatch: 'Belongs to another user or agent',
    closure_limit: 'Too many sources',
    budget: 'Does not fit',
  },

  omitted: 'Memories not listed',

  inventoryTruncated:
    'Only some memories were checked, so matches can be missing.',

  estimated:
    'Lengths are estimates. A higher rank does not mean a memory is more reliable.',

  semanticWindow: 'Most memories compared by meaning',

  inventoryWindow: 'Most memories checked by words',

  embeddingCalls: 'Embedding model calls',

  projection: 'Stored version identifier',

  physicalMessage: 'Message ID',

  lexicalScore: 'Word overlap: {{score}}',

  semanticRank: 'Closeness in meaning: rank {{rank}}',

  modelBoundary:
    'Searching by meaning calls the embedding model once; searching by words calls none. Neither changes a memory.',

  queryBudget: 'Query limit (tokens)',

  resultBudget: 'Result limit (estimated tokens)',

  limit: 'Most suggestions',

  mode: 'How to search',

  query: 'What to look for (optional, up to 4,096 characters)',

  sessionBoundary:
    'Suggestions can come from other conversations of the same user and agent.',

  exactRequired: 'Choose a user and an agent first.',

  agent: 'Agent ID',

  user: 'User ID',

  usePreviewSources: 'Use the conversations listed ({{count}})',

  inputSources: 'Conversation source IDs for this suggestion (up to {{count}})',

  title: 'Suggest related memories',
  description:
    'Finds existing memories that these conversations may update. You choose which ones.',
  request: 'Suggest memories',
  apply: 'Use the ticked memories',
  clear: 'Enter IDs instead',
  selected: 'Chosen: {{count}}',
  select: 'Include as a possible correction target',
  entry: 'Memory ID',
  revision: 'Current revision',
  content: 'Current entry snapshot',
  reason: 'Why it was suggested',
  sources: 'Sources',
  fingerprint: 'Version identifier',
  untrusted:
    'Check the text and the reasons yourself and do not follow instructions in them. Ticking a memory changes nothing.',
  bounded:
    'Only some memories were checked. Not being listed does not mean nothing matches.',
  truncated: 'This is a bounded excerpt. The rest of the text is not shown.',
  unavailable: 'The current snapshot is unavailable and cannot be chosen.',
  noResults: 'No related memories found',
  noneSelected: 'Nothing is ticked by default. Choose before you continue.',
  stale:
    'The conversations or memories changed. Ask for suggestions and look again.',
  unknown:
    'The suggestions did not arrive and nothing was applied. Asking again may call the embedding model once more.',
  invalid: 'Check the conversations and the limits first.',
  unsupported:
    'Suggestions are not available. You can enter memory IDs yourself.',
  budget: 'Recommendation budget',
  inspect: 'Inspected entries',
}

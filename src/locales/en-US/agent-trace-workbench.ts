export const traceWorkbenchMessages = {
  notRecorded: 'Not recorded',
  runStatus: {
    running: 'Running',
    success: 'Succeeded',
    error: 'Failed',
    partial: 'Partial',
    missing: 'Unavailable',
  },
  spanStatus: {
    running: 'Running',
    success: 'Succeeded',
    error: 'Failed',
    unknown: 'Unknown',
  },
  spanKind: {
    node: 'Node',
    llm: 'LLM',
    tool: 'Tool',
    retrieval: 'Retrieval',
    control: 'Control',
    data: 'Data',
    webhook: 'Webhook',
    system: 'System',
  },
  emptyState: {
    noMessageId: {
      title: 'Missing message ID',
      description: 'A message ID is required to look up this trace.',
    },
    redisEvicted: {
      title: 'No trace available',
      description: 'The trace may have expired or may never have been saved.',
    },
    backendEmpty: {
      title: 'No steps available',
      description: 'This run returned no steps.',
    },
    queryError: {
      title: 'Could not load the trace',
      description:
        'Refresh the trace. If the problem persists, try again later.',
    },
    loading: {
      title: 'Loading Trace',
      description: 'Reading the session and its steps.',
    },
  },
  header: {
    spanCount_one: '{{count}} span',
    spanCount_other: '{{count}} spans',
    toolCount_one: '{{count}} tool',
    toolCount_other: '{{count}} tools',
  },
  tabs: {
    payload: 'Input',
    context: 'Context',
    output: 'Output',
    raw: 'JSON',
    errors: 'Errors',
  },
  spanTree: {
    title: 'Execution path',
    waterfall: 'Latency waterfall',
    latency: 'Latency',
  },
  spanRow: {
    view: 'View node {{name}}',
    durationShare: 'Share of total time {{percent}}%',
  },
  spanDetail: {
    empty: 'Select a node.',
    kind: 'Type {{kind}}',
    duration: 'Duration {{duration}}',
    id: 'ID',
    component: 'Component',
    parent: 'Parent node',
    message: 'Message',
  },
  errorPanel: {
    empty: 'No errors recorded for this node',
    emptyHint: 'If the answer looks wrong, check Input and JSON.',
    spanError: 'Node error',
  },
  insight: {
    keyFields: 'Key fields',
    empty:
      'No Prompt, Query, or Context fields could be extracted from this node.',
    contextSource: 'Context source',
    contextEmpty: 'No context recorded',
  },
  io: {
    input: 'Input',
    inputEmpty: 'No input recorded',
    output: 'Output',
    outputEmpty: 'No output recorded',
  },
  raw: {
    currentSpan: 'Current node',
    run: 'This run',
  },
  jsonViewer: {
    notProvided: 'Not provided by the API',
    collapsedLines_one: '... {{count}} line collapsed ...',
    collapsedLines_other: '... {{count}} lines collapsed ...',
    expand: 'Expand {{title}}',
    collapse: 'Collapse {{title}}',
    copy: 'Copy {{title}}',
  },
  debug: {
    title: 'Redacted debug bundle',
    hint: 'For troubleshooting only. Sensitive fields are masked before copying.',
    copy: 'Copy debug bundle',
    copied: 'Debug bundle copied',
  },
}

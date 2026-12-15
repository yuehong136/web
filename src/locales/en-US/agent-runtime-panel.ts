export const runtimePanelMessages = {
  workbench: {
    title: 'Agent runtime workbench',
    description: 'Set starting values, review responses and inspect each step.',
    runTab: 'Run',
    conversationTab: 'Conversation',
    stop: 'Stop',
  },
  progress: {
    interrupted: 'Interrupted',
    unconfirmed:
      'The connection ended before completion was confirmed. Check the output before starting another run.',
    editMessage: 'Edit last message',
    editInputs: 'Review inputs',
    respond: 'Provide input',
    reviewSteps: 'Review steps',
    openAnswer: 'View response',
    stepFailed: 'Error in {{name}}',
    observed: 'Unconfirmed',
    reviewRun: 'Run details',
    openLatest: 'Back to current run',
    history: 'Viewing saved logs',
    loadFailed: 'Could not load recent sessions.',
    loadingSessions: 'Loading sessions…',
    waitingForFirstStep: 'Waiting for the first event',
    noEvents: 'No node events were recorded for this run.',
    stepCount_one: '{{count}} step recorded',
    stepCount_other: '{{count}} steps recorded',
  },
  header: {
    historySession: 'Saved session',
    liveUnnamed: 'Current session',
    lastRunAt: 'Last run {{time}}',
    reset: 'Clear this run',
    close: 'Close the run workbench',
    newSession: 'New session',
  },
  sessionPicker: {
    trigger: 'Session history',
    recentSessions: 'Recent sessions',
    hint: 'Open saved logs without changing the current run.',
    backToLive: 'Current run',
    unnamedSession: 'Untitled session',
    liveBadge: 'Current',
    noTime: 'No time info',
    empty: 'No past sessions',
  },
  runPanel: {
    taskModeHint:
      'Check these inputs before starting the task. Tools may take action during the run.',
    chatModeHint:
      'Set the starting values, then send your message in Conversation.',
    noInputFields:
      'This agent has no required setup. Send a message to test it.',
  },
  chatBox: {
    downloadFailed: 'Attachment download failed',
    emptyTitle: 'Test your agent',
    emptyDescription:
      'Send a message to see its response and follow each step.',
    taskModeDescription:
      'Start the task on the Run tab to see its response and steps here.',
  },
  chatPanel: {
    emptyTitle: 'No messages yet',
    emptyDescription: 'Send the first message to start the session.',
    taskModeTitle: 'Task mode session',
    taskModeDescription:
      'Start the task on the Run tab to see its response and steps here.',
    placeholder: 'Type a test message...',
    attachmentMissingDocId:
      'This attachment has no doc_id and cannot be downloaded',
  },
  thoughtChain: {
    ioSummary: 'Input: {{input}} · Output: {{output}}',
    thoughts: 'Thoughts / Trace',
    toolsUnused: '{{model}} has tool calling off: this step used no tools',
    toolsUnusedUnnamed:
      'The selected model has tool calling off: this step used no tools',
    error: 'Error',
    eventCount_one: '{{count}} event',
    eventCount_other: '{{count}} events',
    itemCount_one: '{{count}} item',
    itemCount_other: '{{count}} items',
    fieldSummary_one: '{{count}} field · {{preview}}...',
    fieldSummary_other: '{{count}} fields · {{preview}}...',
    systemMetadata: 'System metadata',
    actions: {
      action: 'Agent Action',
      tool: 'Tool Call',
      control: 'Flow Control',
      data: 'Data Step',
      system: 'Runtime',
    },
    nodeNames: {
      begin: 'Begin',
      workflowFinished: 'Workflow finished',
      error: 'Run error',
      event: 'Run event',
    },
  },
  toolCall: {
    running: 'Calling {{name}}',
    completed: 'Called {{name}}',
    failed: '{{name}} failed',
    unconfirmed: '{{name}}: result not confirmed',
    imageRunning: 'Generating image',
    imageCompleted: 'Image generated',
    imageFailed: 'Image generation failed',
    imageRefused: 'Image blocked by content moderation',
    imageUnconfirmed: 'Image generation not confirmed',
    arguments: 'Arguments of {{name}}',
    argumentsTruncated: 'Arguments of {{name}} (truncated)',
    error: 'Error from {{name}}',
    imageWaitHint: 'A complex image can take a minute or two.',
    imageRefusedHint:
      "The image was blocked by the provider's content moderation. Change the description and try again.",
    imageFailedHint: 'The image could not be generated. Try again later.',
  },
  tracePanel: {
    stepCount_one: '{{count}} step',
    stepCount_other: '{{count}} steps',
    failedCount_one: '{{count}} failed',
    failedCount_other: '{{count}} failed',
    runningCount_one: '{{count}} running',
    runningCount_other: '{{count}} running',
    toolsUnused: 'Tools not used',
  },
  logPanel: {
    nodeTimeline: 'Node timeline',
  },
  controller: {
    missingCanvasForSave:
      'Missing canvas ID, so the current run context cannot be saved',
    saveFailed: 'Could not save the draft. Check the canvas and try again.',
    inputsSynced: 'Run inputs synced. Start typing test messages',
    missingCanvasForSession:
      'Missing canvas ID, so a session cannot be created',
  },
  logDetail: {
    copySessionId: 'Copy Session ID',
    copyRawJson: 'Copy Raw JSON',
    downloadTrace: 'Download Trace',
    copyTracePaths: 'Copy Trace paths',
    refetchTrace: 'Refresh trace',
    noLatestOutput: 'No recent output to show.',
    latestOutput: 'Latest output',
    downloadJson: 'Download JSON',
    noInputs: 'No starting values were recorded for this run.',
    noTranscript: 'This session has no messages to show.',
  },
  formSheet: {
    unsupportedTitle: 'Editing this node configuration is not supported yet',
    unsupportedDescription:
      'This node type is {{type}}. You can still connect, run or save it on the canvas.',
    jsonLabel: 'JSON',
  },
}

import { memorySourceEntryMessages } from './memory-source-entry'
import { memoryCompactionMessages } from './memory-compaction'
import { memorySourceMessages } from './memory-sources'
import { memoryStartupMessages } from './memory-startup'
import { memoryVerificationMessages } from './memory-verification'
import { memoryTargetMessages } from './memory-targets'
import { memoryIncrementalMessages } from './memory-incremental'
import { memoryRecoveryMessages } from './memory-recovery'
import { memorySegmentMessages } from './memory-segments'

export default {
  memory: {
    compaction: memoryCompactionMessages,
    sourceEntry: memorySourceEntryMessages,
    sources: memorySourceMessages,
    startup: memoryStartupMessages,
    verification: memoryVerificationMessages,
    incremental: memoryIncrementalMessages,
    segments: memorySegmentMessages,
    targets: memoryTargetMessages,
    recovery: memoryRecoveryMessages,
    dreaming: {
      title: 'Maintenance',
      description:
        'Have the model draft memories from your conversations, then review them before they are saved.',
      unsupported:
        'Memories cannot be organized right now. Existing memories can be viewed and used as usual.',
      newJob: 'Choose conversations to organize',
      sourceIds: 'Conversation source IDs',
      sourcePlaceholder: 'One per line, or separated by commas',
      explicitScope:
        'Enter the source IDs of 1–{{count}} conversations. You find them in the details under Conversation sources. Leaving this empty never means the whole bank.',
      invalidSources: 'Enter 1–{{count}} different source IDs, digits only.',
      invalidEntries:
        'Enter up to 32 different memory IDs, each 32 characters of 0–9 and a–f.',
      invalidBudget: 'Use whole numbers: input 1,024–32,768, output 256–8,192.',
      entryIds: 'IDs of memories it may change (optional)',
      entryScope:
        'The model may only suggest changes to these memories. Leave it empty to allow additions only.',
      inspectSources: 'View and register the conversations',
      sourceRegistration: 'Chosen conversations',
      registrationBoundary:
        'Register each conversation before creating a task. This may turn on version history for the whole bank. Withdrawing a conversation cannot be undone and asks you separately.',
      policy: 'Policy',
      policies: {
        general: 'General facts',
        preferences: 'Preferences',
        decisions: 'Decisions',
        procedures: 'Procedures',
      },
      inputBudget: 'Reading limit (tokens)',
      outputBudget: 'Output limit (tokens)',
      budgetBoundary:
        'These are estimates. A conversation that does not fit is left for the next time as a whole, never cut. Actual model usage is shown separately.',
      requiresManaged:
        'Register the conversations you chose before creating a task.',
      create: 'Create task',
      createUnknown:
        'Whether the task was created is not known yet. Keep the operation ID and look in the task list before you retry.',
      findCreatedJob: 'Find this task',
      retryCreate: 'Retry creating it',
      jobs: 'Tasks',
      job: 'Task ID',
      jobState: 'Task state',
      selectJob: 'Choose a task',
      resumeJob: 'Open a task by ID',
      resumePublication: 'Find a publication by operation ID',
      open: 'Open',
      run: 'Start analysis',
      cancel: 'Cancel task',
      explicitRun:
        'Opening or refreshing a task never calls the model. After a failure or interruption the same analysis is continued.',
      analysisOperation: 'Analysis operation ID',
      estimatedInput: 'Text to read (estimated tokens) / limit',
      coverage:
        'Selected {{selected}} · included {{included}} · analyzed {{analyzed}} · deferred {{deferred}}',
      deferred:
        'Some conversations were too long and were not analyzed this time. This does not cover everything you chose.',
      analysisReady:
        'The analysis has finished. Review and publish the candidates. Their content is not verified.',
      runningBoundary:
        'The model may still be working. Refreshing only reads the state. A cancellation is complete once it is confirmed.',
      inputManifest: 'Conversations and progress',
      sourceVersion: 'revision {{revision}} · generation {{generation}}',
      inputDeferred: 'This input is deferred; its body was not analyzed.',
      analysisModel: 'Analysis model',
      usage: 'Actual model usage',
      jobStates: {
        pending: 'Waiting for analysis to start',
        running: 'Analysis running',
        ready: 'Analysis finished',
        failed: 'Analysis failed / needs recovery',
        cancel_requested: 'Cancellation requested',
        canceled: 'Canceled',
        stale: 'Inputs changed',
        redacted: 'Unavailable evidence',
      },
      coverageStates: {
        included: 'Included',
        deferred: 'Deferred',
        analyzed: 'Analyzed',
        stale: 'Source changed; saved body unavailable',
        redacted: 'Source withdrawn; saved body withheld',
      },
      candidates: 'Review candidates',
      noCandidates: 'No reviewable candidates',
      noCandidatesDescription:
        'Create a task and start its analysis first. A successful analysis can also find nothing to save.',
      actions: {
        add: 'Add memory',
        patch: 'Change a memory',
        noop: 'No change',
      },
      candidateStates: {
        pending: 'Awaiting review',
        approved: 'Approved, unpublished',
        rejected: 'Rejected',
        publishing: 'Publication pending',
        published: 'Published',
        stale: 'Stale',
        redacted: 'Redacted',
      },
      candidateRevision: 'candidate version {{revision}}',
      targetEntry: 'Memory to change',
      targetRevision: 'expected to be version {{revision}}',
      selectPublication: 'Select for publication',
      assessment: 'Assessment',
      old_text: 'Before',
      new_text: 'Proposed result',
      provenance: 'Evidence ({{count}})',
      redacted:
        'The source changed or is no longer available. The text is hidden and cannot be approved or published.',
      approve: 'Approve candidate',
      reject: 'Reject candidate',
      reviewUnknown:
        'Whether the review was saved is not known yet. Refresh before you retry.',
      retryReview: 'Retry the review',
      conflict:
        'Something changed. Refresh and check again before you continue. Keep the operation ID of any publication whose result is unknown.',
      publishBoundary:
        'Only approved candidates can be published, up to {{count}} at a time. It can take a moment before they are found in searches.',
      publishSelected: 'Publish selected candidates ({{count}})',
      anotherBatch: 'Publish another batch',
      refreshRejected: 'Check again before reviewing',
      notes: {
        separate:
          'What the model drafts is kept apart as candidates and never becomes a memory by itself.',
        review:
          'Only candidates you approve and publish are saved. A finished analysis does not mean the content is true, so check the sources.',
        click:
          'Opening or refreshing this page never calls the model. Analysis starts only when you click.',
      },
    },
    writers: {
      rawPublished: 'Raw conversation publication confirmed.',
      queueUnconfirmed:
        'The raw conversation is indexed, but extraction queue acknowledgement is still unconfirmed.',
      appendPending: 'Raw conversation publication is pending.',
      queueState: 'Extraction queue',
      rawSource: 'Raw source ID',
      extractionTask: 'Extraction task ID',
      noExtraction: 'This bank does not require an extraction task.',
      extractionBoundary:
        'A submitted queue task is not completed extraction. Check the worker task separately; this receipt does not confirm extracted facts.',

      activation:
        'This applies to the entire memory bank: later changes keep versions, and existing memories can still be read.',
      managed:
        'Every change in this memory bank keeps a version you can look up and restore.',
      append: 'New conversations',
      automatic_extraction: 'Automatic extraction',
      fifo: 'Removing the oldest records when full',
      supported: 'Supported',
      unavailable: 'Unavailable',
      operationBoundary:
        'A change can take a moment to take effect. Follow it under Activity.',
      legacyDrain:
        'Before deployment, operators must drain legacy writers and verify untracked tasks. Unknown writes can block deletion until reconciled.',
      status: 'Changes and writing',
      missing:
        'Not available right now: {{features}}. Existing memories can still be read.',
    },
    deletion: {
      description:
        'Writing and retrieval stop first. When writes in progress have ended, the memory bank and its data are deleted. Backups and other copies are not covered.',
      completed: 'Memory bank deletion confirmed',
      pending:
        'Deleting. Waiting for writes in progress to end and data to be cleaned up.',
      lifecycle: 'Bank lifecycle',
      notConfirmed: 'Not confirmed',
      blockedBy: 'Waiting on',
      operatorRequired:
        'The result of one write is not known and an administrator has to check it. Keep the operation ID; deleting again does not help.',
      keepOperation:
        'Keep the operation ID until the deletion is confirmed. Refreshing the status does not move the cleanup along.',
      unavailable: 'This memory bank cannot be deleted right now.',
      drain: {
        active_attempts: 'Writes in progress',
        unknown_attempts: 'Writes with an unknown result',
        pending_appends: 'Conversations waiting to be saved',
        untracked_tasks: 'Tasks without a record',
      },
    },
    revisions: {
      notCertified: 'Not everything is finished',
      trackedCleanup: 'Search data cleanup',
      retainedCopies:
        'This covers the data the system keeps track of, not backups or other copies.',

      managedForgetScope:
        'Agents will no longer use this memory, and its earlier text is hidden as well. The original conversation, other memories and backups are kept. Cleanup is shown separately.',
      inflight:
        'An earlier request may still be running. Keep the operation ID and refresh the status later. An administrator may have to check before it can go on.',
      title: 'Change this memory',
      adoptDescription:
        'To change it, turn on version history first. Nothing is turned on until you confirm.',
      activationImpact:
        'This applies to the entire memory bank: for now, new memories cannot be written automatically and the bank cannot be deleted. Existing memories can still be read.',
      managedImpact:
        'Version history is on for this memory bank: for now, new memories cannot be written automatically and the bank cannot be deleted. Existing memories can still be read.',
      activationConfirm: 'I understand this applies to the entire memory bank.',
      adopt: 'Turn on version history',
      userAsserted:
        'A change by hand is your own statement. Sources show where a memory came from, not that it is true.',
      version: 'Version {{revision}}',
      refresh: 'Refresh',
      replace: 'Replace all of it',
      exactPatch: 'Replace one passage',
      content: 'New text',
      oldText: 'Text to replace (must appear only once)',
      newText: 'Replace with',
      reason: 'Reason',
      preview: 'Preview the change',
      submit: 'Submit the change',
      previewTitle: 'Before and after',
      estimatedTokens: 'Estimated tokens: {{count}}',
      before: 'Before',
      after: 'After',
      history: 'Earlier versions and sources',
      redacted: 'The text was removed.',
      firstHistory: 'Back to the newest',
      source: 'Source',
      scope: 'Source scope',
      sourceManaged: 'Registered',
      sourceUnmanaged: 'Not registered',
      adoptSource: 'Register this conversation',
      withdraw: 'Withdraw this conversation',
      withdrawScope:
        'Permanently stops using this conversation and the memories drawn from it, and hides their earlier text. Backups and other copies are not deleted. Cleanup is shown separately.',
      withdrawConfirm:
        'I confirm withdrawing this conversation and the memories drawn from it.',
      withdrawn:
        'This conversation is no longer used. See the operation status for the cleanup.',
      operation: 'Operation status',
      publication: 'Saving',
      indexSync: 'Updating search',
      supply: 'Use',
      cleanup: 'Data cleanup',
      complete: 'Complete',
      pendingShort: 'Not finished yet',
      ready: 'The operation is confirmed ready.',
      pending:
        'This has not finished. Refresh the status, or have it continue.',
      refreshStatus: 'Refresh status',
      reconcile: 'Reconcile this operation',
      statusFailed:
        'The status could not be read. Keep this operation ID and refresh later; do not submit again.',
      conflict: 'The text has changed. Refresh, compare again, then submit.',
      unknown:
        'The result is not known yet. Look at this operation and have it continue; do not submit again.',
      failed: 'The request did not finish. Refresh to see the current state.',
      unsupported: 'Memories in this bank cannot be changed.',
      unsafeId:
        'The number of this older record cannot be read exactly. Editing is off so that no other record is changed by mistake.',
      capabilitiesFailed: 'Could not check whether this memory can be changed.',
      readOnly: 'This memory cannot be changed right now.',
      managedNotice:
        'Version history is on for this memory bank: for now, new memories cannot be written automatically and the bank cannot be deleted. Existing memories can still be read.',
      legacyForgetScope:
        'Agents will no longer find this record. The original conversation, other memories, history and backups are kept. To withdraw a whole conversation, open its source details.',
      restore: 'Restore this version',
      current: 'Current version',
      origins: {
        legacy: 'Original text',
        legacy_adoption: 'Original text',
        manual: 'Changed by hand',
        manual_correction: 'Changed by hand',
        consolidated: 'Drafted by the model, reviewed by a person',
        generated_adoption: 'Extracted from a conversation',
        other: 'Other change',
      },
      stepwise: 'Compare before changing',
      stepwiseNote:
        'Give a reason and look at the difference before you submit. This is version {{revision}}.',
      withdrawTitle: 'Stop using this conversation…',
    },
    page: {
      title: 'Memory banks',
      results: 'Memory banks: {{count}}',
      create: 'Create memory bank',
      notes: 'How this works',
    },
    common: {
      allMemories: 'All memory banks',
      loading: 'Loading...',
      online: 'Online',
      notEditable: 'Locked after creation',
      selectedCount: '{{count}} selected (1 required)',
      clear: 'Clear',
      unavailable: 'Not available for this memory bank',
    },
    validation: {
      nameRequired: 'Enter a name.',
      memoryTypeRequired: 'Select at least one memory type.',
      rawRequired: 'Raw memory is required.',
      selectEmbeddingRequired: 'Select an embedding model.',
      selectLlmRequired: 'Select a large language model.',
    },
    toast: {
      createSuccess: 'Memory bank "{{name}}" created.',
      createFailed: 'Failed to create memory bank.',
      updateFailed: 'Failed to update memory bank.',
      deleteSuccess: 'Memory bank deleted.',
      deleteFailed: 'Failed to delete memory bank.',
      updateMessageStatusFailed: 'Failed to update message status.',
      forgetMessageSuccess: 'Message forgotten.',
      forgetMessageFailed: 'Failed to forget message.',
    },
    dialog: {
      createTitle: 'Create memory bank',
      createDescription: 'Configure the basic information and models.',
      editTitle: 'Edit memory bank',
      editDescription: 'Update the memory bank name and avatar.',
      editSettingsTip: 'Open settings to edit more configuration.',
    },
    stats: {
      totalMemories: 'Memory banks',
      totalMessages: 'Messages',
      totalStorage: 'Storage',
      activeMemories: 'Active',
    },
    filters: {
      memoryType: 'Memory type',
      raw: 'Raw',
      rawDescription: 'Raw conversation content between the user and agent.',
      semantic: 'Semantic',
      semanticDescription:
        'General knowledge and facts about the user and world.',
      episodic: 'Episodic',
      episodicDescription: 'Specific timestamped events and experiences.',
      procedural: 'Procedural',
      proceduralDescription: 'Learned skills, habits, and procedures.',
      searchPlaceholder: 'Search memory banks...',
      searchTypePlaceholder: 'Search memory types...',
      selectTypePlaceholder: 'Select memory types...',
      noTypeFound: 'No memory types found.',
      required: 'Required',
      tooltip:
        'Raw: raw conversation content between the user and agent (required by default).\nSemantic: general knowledge and facts about the user and world.\nEpisodic: specific timestamped events and experiences.\nProcedural: learned skills, habits, and procedures.',
    },
    fields: {
      name: 'Name',
      namePlaceholder: 'Enter memory bank name',
      avatar: 'Avatar',
      avatarUploadTips: 'JPG and PNG supported, up to 5 MB',
      description: 'Description',
      descriptionPlaceholder: 'Enter a description',
      storageType: 'Storage type',
      permission: 'Permission',
      createdAt: 'Created',
      updatedAt: 'Updated',
      graph: 'Graph',
      table: 'Table',
      onlyMe: 'Only me',
      team: 'Team',
      embeddingModel: 'Embedding model',
      embeddingModelTooltip:
        'Converts text into vectors for semantic similarity search and memory retrieval.',
      llm: 'Large language model',
      llmTooltip:
        'Analyzes conversation content, extracts key information, and generates structured memory summaries.',
    },
    empty: {
      listTitle: 'No memory banks yet',
      listDescription:
        'Create your first memory bank so AI can remember conversations.',
      searchTitle: 'No matching memory banks',
      searchDescription: 'Adjust your search or filters.',
      startTitle: 'Give your agents a memory',
      createDescription:
        'Choose memory types, storage and the models that extract memories.',
      createCta: 'Create',
      agentTitle: 'Use memory in an agent',
      agentDescription:
        'Agents read and write memory banks from their retrieval and message steps.',
      agentCta: 'Open agents',
      createCardDescription: 'Remember conversations, facts and skills',
      messagesTitle: 'No messages',
      messagesDescription:
        'When agents use this memory bank, conversation content will be recorded here.',
    },
    messages: {
      title: 'Messages',
      description:
        'Memory extraction uses the prompts and temperature configured in advanced settings.',
      searchPlaceholder: 'Search messages...',
      total: '{{count}} messages',
      agent: 'Agent',
      sessionId: 'Session ID',
      type: 'Type',
      forgetAt: 'Forget at',
      enable: 'Enabled',
      content: 'Content',
      contentEmbed: 'Embedding vector',
      viewContent: 'View content',
      loadContentFailed: 'Failed to load message content',
      conversation: 'Conversation',
      rawContent: 'Raw content',
      userInput: 'User input',
      agentResponse: 'Agent response',
      extractedMemories: 'Extracted memories',
      vectorDimensions: '{{count}} dimensions',
      forget: 'Forget',
      forgetTitle: 'Forget message',
      forgetDescription:
        'After this message is forgotten, agents will no longer retrieve it.',
      noMessages: 'No messages',
      previous: 'Previous',
      next: 'Next',
      pageStatus: 'Page {{page}} of {{totalPages}}',
    },
    model: {
      loading: 'Loading models...',
      noChatModels:
        'No chat models available. Add one in model providers first.',
      chatPlaceholder: 'Select a chat model',
      chatEmpty: 'No matching chat models found',
    },
    upload: {
      invalidType: 'Select an image file.',
      tooLarge: 'Avatar image must be 5 MB or smaller.',
      readFailed: 'Failed to read the file.',
      changeAvatar: 'Change avatar',
      removeAvatar: 'Remove avatar',
    },
    config: {
      title: 'Memory bank settings',
      description: 'Configure basic information and advanced settings.',
      basicInfo: 'Basic information',
      modelConfig: 'Model configuration',
      advancedSettings: 'Advanced settings',
      messageLockedHint: '{{count}} messages exist',
      messageLockedBanner:
        '{{count}} messages exist. Some configuration cannot be modified.',
      memorySize: 'Memory size',
      memorySizeTooltip:
        'Counts each message content plus its embedding vector (about content plus dimensions times 8 bytes).\nFor example, a 1 KB message with 1024-dimension embeddings uses about 9 KB. The 5 MB default stores about 500 messages.',
      forgettingPolicy: 'Forgetting policy',
      fifo: 'First in, first out (FIFO)',
      lru: 'Least recently used (LRU)',
      temperature: 'Temperature',
      temperatureTooltip:
        'Controls output randomness. Higher values produce more varied output.',
      systemPrompt: 'System prompt',
      systemPromptPlaceholder: 'Set the system prompt for memory extraction...',
      userPrompt: 'User prompt',
      userPromptPlaceholder: 'Set the user prompt for memory extraction...',
      saveSuccess: 'Saved',
      saveFailed: 'Save failed',
    },
    toolbar: {
      detailedTime: 'Detailed time',
      compactTime: 'Compact time',
      relativeTime: 'Relative time',
      descending: 'Desc',
      ascending: 'Asc',
      gridView: 'Grid view',
      listView: 'List view',
    },
    pagination: {
      total: '{{count}} items',
      previous: 'Previous',
      next: 'Next',
    },
    deleteDialog: {
      title: 'Delete memory bank',
      description:
        'After deletion, all messages in this memory bank will be removed and agents will no longer retrieve them.',
    },
    detail: {
      listSeparator: ', ',
      noModel: 'No model set',
      forgetMessage: 'Forget record #{{id}}',
      viewLabel: 'View',
      settingsPathTitle: 'Tune memory extraction',
      settingsPathDescription:
        'Choose the extraction model, memory types and forgetting policy.',
      settingsPathCta: 'Open settings',
      settingsSections: 'Settings sections',
      lockedHint: 'Read-only for now',
    },
    workspace: {
      stateHelp: 'Page scope and lifecycle help',

      sourcePage: 'Page {{page}} · Sources on this page: {{count}}',
      messageId: 'Message ID',
      title: 'Memory workspace',
      description:
        'See what AI remembers, trace each memory, and verify retrieval.',
      strategy: 'Settings & policies',
      testRecall: 'Test retrieval',
      memories: 'Extracted memories',
      sources: 'Conversation sources',
      all: 'All states',
      enabled: 'Enabled',
      disabled: 'Disabled',
      forgotten: 'Forgotten',
      stateFilter: 'Filter states on this page',
      pageOverview:
        'This page: {{sources}} sources · {{memories}} extracted memories',
      pageScope:
        '{{count}} extracted memories are enabled. Counts and state filters apply to this page only.',
      sessionPlaceholder: 'Find a source by its full session ID',
      checkSession: 'Check the session ID or clear the filter to try again.',
      lifecycleHint:
        'Forgotten records remain visible for traceability and their state cannot be changed. Sources and extracts have independent states; forgetting a source does not automatically forget its extracts.',
      toggleMessage: 'Toggle message {{id}}',
      noEntries: 'No matching memories here',
      noEntriesDescription:
        'Switch to conversation sources, adjust the state filter, or check another page.',
      source: 'Source',
      extractCount: 'Extracted memories: {{count}}',
      copySession: 'Copy source session ID',
      noContent: 'No content preview; open details',
      forgetExplanation:
        'This marks the selected record with a forgetting time. It can no longer be retrieved or re-enabled, but stays visible in the list. Related sources and extracts are not forgotten together.',
      inspect: 'Memory details',
      inspectDescription:
        'Its text, where it came from and its earlier versions.',
      technicalDetails: 'IDs and raw data',
      recallDescription:
        'Finds memories by meaning, so the words do not have to match.',
      recallQuestion: 'What should AI remember?',
      recallPlaceholder: 'For example: What do I like to eat?',
      recall: 'Search',
      recallOptions: 'Retrieval parameters',
      threshold: 'Similarity threshold',
      recallReady: 'Try a real question',
      recallBoundary:
        'This only looks up existing memories. It writes no answer and saves nothing new. When an agent uses its memory depends on how that agent is set up.',
      recallResults: '“{{query}}” · {{count}} results (up to 5)',
      recallError:
        'Retrieval failed. Check the model service or try again later.',
      noRecall: 'No matching memories recalled',
      noRecallDescription:
        'Rephrase your question or adjust the similarity threshold and try again.',
      memoryActions: 'Actions for {{name}}',
      capacity: 'Capacity limit',
      cardDescription:
        'Build context for future conversations from facts, experiences, and habits.',
      listHint: 'Open a memory to inspect content or test retrieval',
      settingsDescription:
        'Control how memories are extracted, retained, and shared.',
      unsaved: 'Unsaved changes',
      saved: 'Configuration synced',
      resetChanges: 'Discard unsaved changes',
      leave: {
        title: 'You have unsaved settings',
        description: 'Changes that are not saved are lost if you leave now.',
        stay: 'Keep editing',
        confirm: 'Leave without saving',
      },
      identityTab: 'Identity & models',
      policyTab: 'Capacity & forgetting',
      extractionTab: 'Extraction',
      modelLock:
        'Memory types, the embedding model and the extraction model can only be changed after the memory is confirmed empty.',
      policyDescription:
        'Set a capacity limit and choose a forgetting policy for capacity management.',
      capacityDescription:
        'This is a configured limit, not current usage. Both message content and embedding vectors consume capacity.',
      forgettingDescription:
        'FIFO forgets older records first; LRU prioritizes records used less recently.',
      extractionDescription:
        'Control how the model extracts memories from new conversations. These prompts and temperature apply to extraction, independently of agent conversation prompts.',
      agentFilter: 'Filter by agent',
      allAgents: 'All agents',
      searchContent: 'Search memory content',
      searchHint: 'Finds memories by meaning. Press Enter to see the results.',
      conversationWith: 'Conversation with {{name}}',
      unknownAgent: 'an agent',
      sourceMessageId: 'Source message ID',
      memoriesIntro:
        'What was remembered from conversations. Open one to see its source and details.',
      sourcesIntro: 'The conversations these memories came from.',
    },
    edit: {
      content: 'Memory text',
      hint: 'Click the text to change it',
      unsaved: 'Unsaved changes',
      saving: 'Saving…',
      waiting: 'Sent. Waiting for it to take effect…',
      saved: 'Saved',
      undone: 'Undone. The earlier text is back.',
      restored: 'Restored the version you chose',
      undo: 'Undo',
      failed: 'This was not saved. Check the current text and try again.',
      conflict:
        'This memory was just changed elsewhere, so your change is not saved yet. It now says:',
      tooLong: 'This is too long to save. Shorten it first.',
      reason: 'Edited in memory details',
      undoReason: 'Undid the last change',
      restoreReason: 'Restored version {{revision}}',
      replaceTitle: 'Replace what you are writing?',
      replaceNote:
        'Your changes are not saved yet. Restoring version {{revision}} will discard them.',
      replace: 'Replace and restore',
      discardTitle: 'Discard your changes?',
      discardNote: 'What you have not saved will be lost.',
      discard: 'Discard changes',
      keepEditing: 'Keep editing',
    },
  },
}

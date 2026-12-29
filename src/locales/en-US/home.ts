import { chatImages } from './chat-images'

export default {
  home: {
    images: chatImages,
    empty: {
      title: 'What are you working on?',
      description: 'Drop in a file or type @ to choose an app or connector.',
      suggestions: 'Ways to start',
      appDescription: '{{name}} will answer. Press + to switch apps.',
      refinements: 'Add instructions to your draft',
    },
    starters: {
      summarize: 'Summarize',
      summarizePrompt:
        'Summarize the main conclusions from my sources and cite the evidence for each one.',
      compare: 'Compare options',
      comparePrompt:
        'Compare these options, their supporting evidence, and the questions still to resolve.',
      draft: 'Plan next steps',
      draftPrompt:
        'Draft a concise action plan from the background material and list the next steps.',
      explain: 'Explain a concept',
      explainPrompt:
        'Explain this concept in plain language and give one example:',
      read: 'Read this file',
      readPrompt:
        'Summarize the attached file. For each conclusion, quote the supporting passage and identify its section.',
      crossCheck: 'Compare files',
      crossCheckPrompt:
        'Compare the attached files. Show where they agree, where they conflict and which file supports each claim.',
      lookup: 'Find evidence',
      lookupPrompt:
        'Find relevant passages in this app’s knowledge base. Include the source of each passage and flag any gaps in the evidence.',
      gaps: 'Flag gaps',
      gapsPrompt:
        'Separate confirmed facts from assumptions and list the questions that remain open.',
      cite: 'Cite sources',
      citePrompt:
        'Cite the source of each key claim. If a claim lacks evidence, say so.',
      checklist: 'Add a checklist',
      checklistPrompt:
        'End with a short checklist of next steps in priority order.',
    },
    greeting: {
      morning: 'Good morning',
      afternoon: 'Good afternoon',
      evening: 'Good evening',
      knowledge_one: '{{count}} knowledge base',
      knowledge_other: '{{count}} knowledge bases',
      mcp_one: '{{count}} connector',
      mcp_other: '{{count}} connectors',
      availableOne: '{{item}} available',
      availableBoth: '{{first}} and {{second}} available',
    },
    continue: {
      title: 'Continue working',
      app: 'Chat app',
      knowledge: 'Knowledge base',
      documents_one: '{{count}} document',
      documents_other: '{{count}} documents',
      chunks_one: '{{count}} chunk',
      chunks_other: '{{count}} chunks',
      messages_one: '{{count}} message',
      messages_other: '{{count}} messages',
    },
    input: {
      welcomePlaceholder: 'Ask a question or describe a task',
      chatPlaceholder: 'Type a message, press Enter to send',
      stop: 'Stop receiving',
      selectSkills: 'Select connectors or apps',
      addAttachment: 'Add attachment',
      inspiration: 'Get inspiration',
      selectModelFirst: 'Select a chat model first.',
      removeSelection: 'Remove {{name}}',
    },
    history: {
      loadFailed: 'Couldn’t load the conversation history.',
      createFailed: 'Couldn’t create the conversation.',
    },
    answerStatus: {
      stopped: 'Stopped receiving the reply.',
      unconfirmed:
        'No completion signal arrived, so the result is unconfirmed.',
      network:
        'The network connection was interrupted. Check your connection and try again.',
      timeout: 'The request timed out. Try again later.',
      unauthorized: 'Your session has expired. Sign in again and retry.',
      rateLimited: 'Too many requests. Wait a moment and try again.',
      serverError: 'The service is temporarily unavailable. Try again later.',
      business: 'The reply couldn’t be completed.',
      failed: 'The request failed. Try again later.',
      restored: 'There is no new reply, so the previous one is back.',
    },
    queue: {
      tools:
        'Messages that use connectors or skills can’t be queued. Send this one when the reply is complete.',
    },
    tabs: {
      writing: 'Writing',
      ppt: 'PPT',
      video: 'Video',
      design: 'Design',
      excel: 'Excel',
      web: 'Web',
      podcast: 'Podcast',
      chart: 'Charts',
    },
    mentions: {
      title: 'Choose a document, app or connector',
      search: 'Search documents, apps and connectors',
    },
    skillPanel: {
      loadFailed: 'Failed to load connectors',
      searchPlaceholder: 'Search connectors',
      searchApps: 'Search apps',
      searchHistory: 'Search conversations',
      loadAppsFailed: 'Couldn’t load apps.',
      noHistoryMatch: 'No matching conversations',
      searchingHistory: 'Looking through older conversations…',
      done: 'Done',
      skills: 'Connectors',
      apps: 'Apps',
      noSkillMatch: 'No matching connectors',
      noSkills: 'No connectors available',
      noAppMatch: 'No matching apps',
      noApps: 'No apps available',
      historyTitle: '{{name}} conversation history',
      newConversation: 'Start a new conversation',
      noHistory: 'No conversation history',
      unnamedConversation: 'Untitled conversation',
      addInSettings: 'Add connectors in Settings',
      selectedCount: '{{count}} selected',
    },
    attachments: {
      title: 'Attachments',
      add: 'Add files',
      close: 'Close attachments',
      pick: 'Click or drag files here',
      release: 'Release to upload',
      limits:
        'Images, documents and more. Up to {{count}} files, {{size}} MB each.',
      uploading: 'Uploading {{percent}}%',
      failed: 'Upload failed',
      failedRetry: 'Upload failed. Click to retry',
      remove: 'Remove {{name}}',
      retry: 'Retry {{name}}',
      uploaded: 'File {{name}} uploaded',
      tooLarge: 'File {{name}} exceeds the size limit',
      uploadingHint: 'Uploading...',
      waitForUploads: 'Sending waits until the uploads finish.',
      errorHint: 'Retry or remove failed uploads before sending.',
      limitReached:
        'You can attach up to {{limit}} files. Extra files were skipped.',
      retryScopeChanged:
        'Restore the original model and connectors to retry, or attach the files again and send a new message.',
      ready_one: '{{count}} file ready to send',
      ready_other: '{{count}} files ready to send',
      dropTitle: 'Release to upload files',
      dropDescription: 'Images, documents and more are supported',
    },
    mcpOptions: {
      title: 'Connector call settings',
      description:
        'How the selected connectors (MCP services) are called in this chat.',
      timeout: 'Timeout (ms)',
      timeoutHint: 'Longest wait for one tool call, {{min}}–{{max}} ms',
      verbose: 'Detailed tool calls',
      verboseHint: 'Report each tool call with its arguments and results',
    },
    localThreads: {
      title: 'Earlier in this visit',
      open: 'Earlier chats',
      newChat: 'New chat',
    },
    thread: {
      fullWidth: 'Full width',
      readingWidth: 'Reading width',
    },
  },
}

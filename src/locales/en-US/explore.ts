export default {
  explore: {
    attachmentOnlyPrompt: 'Please analyze these attachments',
    assistantFallback: 'AI Assistant',
    welcomeDescription: 'How can I help?',
    dragUpload: {
      title: 'Release to upload files',
      description: 'Images, documents, and more are supported',
      titleShort: 'Release to upload',
      action: 'Click or drag files here',
      limits:
        'Supports images, documents, and more. Up to {{count}} files, {{size}}MB each.',
    },
    tabs: {
      workspace: 'Workspace',
      topics: 'Topics',
      settings: 'Settings',
    },
    sidebar: {
      navigation: 'Explore navigation',
      discover: 'Discover',
      loadingApps: 'Loading apps...',
      loadFailed: 'Failed to load',
      noApps: 'No apps',
      selectAppFirst: 'Select an app first',
      settingsComingSoon: 'Settings are under development...',
    },
    conversations: {
      actions: 'Actions for {{name}}',
      loading: 'Loading...',
      new: 'New conversation',
      fallbackName: 'New conversation',
      rename: 'Rename',
      renameField: 'New name for {{name}}',
      renameRetry: 'This name wasn’t saved. Try again.',
      renameFailed:
        'Couldn’t rename the conversation. It’s still called “{{name}}”.',
      delete: 'Delete',
      deleteTitle: 'Delete “{{name}}”?',
      deleteDescription:
        'Its messages and the files uploaded to it will be deleted too. This can’t be undone.',
      deleted: 'Conversation deleted',
      deleteFailed: 'Couldn’t delete “{{name}}”. It’s back in the list.',
      groups: {
        today: 'Today',
        yesterday: 'Yesterday',
        last7Days: 'Last 7 days',
        earlier: 'Earlier',
      },
    },
    regenerate: {
      title: 'Regenerate this reply?',
      laterTurns_one:
        'Once the new reply is complete, the turn after it will be removed and can’t be recovered. If you stop it or it fails, the conversation stays as it is.',
      laterTurns_other:
        'Once the new reply is complete, the {{count}} turns after it will be removed and can’t be recovered. If you stop it or it fails, the conversation stays as it is.',
      restored: 'There’s no new reply, so the conversation is back as it was.',
    },
    header: {
      market: 'App Market',
      chatSettings: 'Chat settings',
      chatSettingsUnsaved: 'Chat settings, unsaved changes',
    },
    empty: {
      suggestions: 'Ways to start',
    },
    market: {
      added: 'Added',
      addToWorkspace: 'Add to workspace',
      kind: 'Chat app',
    },
    prompts: {
      explain: { label: 'Explain this concept' },
      code: { label: 'Write code' },
      summarize: { label: 'Summarize key points' },
      translate: { label: 'Translate text' },
    },
    sender: {
      onlineSearchUnavailable: 'Web search needs a Tavily key in this app',
      appModel: 'App default',
      placeholder:
        'Type a message, press Enter to send, or send attachments directly',
      uploadFile: 'Upload file',
      stop: 'Stop receiving',
      thinking: 'Deep research',
      onlineSearch: 'Web search',
      uploading: 'Uploading...',
      attachmentsReady: '{{count}} attachments ready',
      canSendDirectly: 'Ready to send',
      uploadErrorHint: 'Retry or remove failed uploads before sending.',
    },
    attachmentStatus: {
      retry: 'Retry {{name}}',
      remove: 'Remove {{name}}',
      failed: 'Upload failed',
      uploading: 'Uploading {{percent}}%',
      error: 'Upload failed. Click to retry',
      ready: 'Ready · {{type}} · {{size}}',
      image: 'Image',
      openPreview: 'Open preview for {{name}}',
    },
    toast: {
      copied: 'Copied to clipboard',
      copyFailed: 'Copy failed',
      assistantError: 'Sorry, something went wrong. Please try again.',
      uploadSuccess: 'File {{name}} uploaded',
      uploadFailed: 'Upload failed: {{message}}',
      fileTooLarge: 'File {{name}} exceeds the size limit',
    },
  },
}

export const workflowMessages = {
  allowAnonymous: 'Allow anonymous requests',
  anonymousWarning:
    'When enabled, anyone with this URL can run the workflow. Leave it off to block requests without authentication.',
  sqlHostLimit:
    'The database host must resolve to a public address. Local and private networks are blocked.',
  webhookRejected:
    'Test rejected. Check ownership, authentication and the saved webhook settings.',
  httpLimits:
    'Use public HTTP or HTTPS addresses. Redirects are blocked. A proxy requires a public destination IP and a proxy URL without a path or credentials.',
  thinkingPolicy: {
    label: 'Thinking mode',
    enabled: 'On',
    disabled: 'Off',
    default: 'System default',
    description:
      'For supported Qwen, Kimi and GLM models. Qwen 3 thinking is off by default.',
  },
  fileChunks: {
    label: 'File chunks',
    description:
      'Split uploaded files into text chunks for later steps without adding them to a knowledge base.',
    method: 'Document type',
    uploads: 'Uploaded files',
    inputs: 'Source files',
    required: 'Choose a file input.',
    language: 'Document language',
    english: 'English',
    chinese: 'Chinese',
    from_page: 'First page',
    to_page: 'Last page',
    last: 'End of file',
    invalid: 'The last page must not precede the first page.',
    parsers: {
      naive: 'General',
      paper: 'Research paper',
      book: 'Book',
      presentation: 'Slides',
      manual: 'Manual',
      laws: 'Legal text',
      qa: 'Q&A',
      table: 'Table',
      resume: 'Résumé',
      picture: 'Image',
      one: 'Whole file',
      audio: 'Audio',
      email: 'Email',
      tag: 'Tags',
    },
  },
  sharedTools: {
    label: 'Tools used',
    empty: 'No tool steps available. The trace may have expired.',
    failed: 'Could not load tool steps.',
    denied: 'You cannot view tool steps with this link.',
  },
}

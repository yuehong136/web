export const memorySourceMessages = {
  jobSources: 'See how these conversations were submitted',
  attributionBoundary:
    'Only the account of the submitter is confirmed. Roles, times and content are as submitted and were not verified.',
  segmentCount: 'Parts: {{count}}',
  format: 'Format',
  structured: 'Split by role',
  legacy: 'Older format, not split',
  submitter: 'Submitted by',
  authenticatedSubmission: 'Signed-in account',
  submitterUnknown: 'Not recorded',
  receivedAt: 'Received',
  eventTime: 'When it took place',
  callerDeclared: 'As stated by the submitter',
  unknown: 'Unknown',
  referenceTime: 'Time used for analysis',
  humanBoundary:
    'Human verification is a separate judgment about a current entry and its source versions. Submission authentication does not create that judgment.',
  rolesDeclared:
    'Roles below are client declarations. A tool label does not prove that a tool ran or validated the content.',
  segment: 'Part {{count}}',
  roles: {
    user: 'User',
    assistant: 'Assistant',
    tool: 'Tool',
    unknown: 'Unknown role',
  },
  legacyBoundary:
    'This legacy record has no structured role receipt. Labels in its body are not parsed into trusted speakers.',
  inspect: 'See submission details',
  idle: 'Read only when you ask. This calls no model and changes no memory.',
  changed:
    'This conversation changed or is no longer available. Refresh and look again.',
  failed: 'The submission details could not be read. Refresh and try again.',
  digest: 'Submission checksum',
  close: 'Hide submission details',
}

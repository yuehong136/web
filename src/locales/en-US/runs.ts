export default {
  runs: {
    title: 'Reliable runs',
    description:
      'Each one is a run of its own. It goes on when you close the page, and you can come back to it.',
    backToExplore: 'Back to trial run',
    copyLink: 'Copy link',
    linkCopied: 'Link copied. Only you can open it.',
    copyFailed: 'Could not copy',
    id: 'Run ID',
    list: {
      title: 'My runs',
      new: 'New run',
      show: 'Show the list of runs',
      empty: 'No runs yet',
      emptyDescription: 'They appear here once you start one.',
      failed: 'Could not load your runs',
      noText: 'Text deleted',
    },
    start: {
      placeholder: 'Write what the agent should work on',
      submit: 'Start run',
      starting: 'Starting',
      tooLong: 'This is too long. The limit is {{max}} characters.',
    },
    status: {
      queued: 'Queued',
      running: 'Running',
      waiting: 'Waiting for someone',
      waitingForm: 'Waiting for you',
      waitingApproval: 'Waiting for approval',
      cancelRequested: 'Cancelling',
      completed: 'Completed',
      failed: 'Failed',
      cancelled: 'Cancelled',
      interrupted: 'Needs checking',
    },
    connection: {
      retrying: 'Connection lost. Reconnecting. The run is not affected.',
      polling:
        'You have several pages open, so this updates every few seconds.',
      signedOut:
        'Your session has ended, so this no longer updates. The run is not affected.',
      signIn: 'Sign in again',
      gone: 'You cannot see this run',
      goneDescription: 'It may have been deleted, or someone else started it.',
      failed: 'Could not load the run',
    },
    form: {
      title: 'Your input is needed',
      until: 'Submit before {{time}}, or the run is cancelled.',
      submit: 'Submit',
      submitting: 'Submitting',
      optional: 'Optional',
      required: 'Fill this in',
      number: 'Enter a number',
      approval:
        'An action is waiting for approval. The run goes on after that.',
    },
    cancel: {
      action: 'Cancel run',
      title: 'Cancel this run?',
      description: 'The run stops and cannot be continued.',
      sent: 'Actions already sent ({{count}}) are not undone.',
      keep: 'Keep running',
    },
    pending: {
      title: 'Not confirmed yet',
      description:
        'The request may already have taken effect. Checking again does not repeat it.',
      action: 'Check again',
    },
    ended: {
      noAnswer: 'The run completed without any output.',
      redacted: 'The text was deleted at the end of its retention period.',
      cancelled: 'The run was cancelled.',
      workflowFailed: 'The workflow hit an error, so the run stopped.',
      valueNotSupported:
        'The workflow produced something that cannot be saved, so the run stopped.',
      modelNotSupported:
        'The workflow uses a model that is not supported yet, so the run stopped.',
      toolNotDeclared:
        'The workflow uses a tool that is not registered, so the run stopped.',
      failed: 'The run hit an error and stopped.',
      outcomeUnknown:
        'An action was sent, but we could not confirm whether it went through. Check it in the other system before you start again.',
      stopped:
        'The run stopped before it was finished. If actions are listed below, check them before you start again.',
    },
    actions: {
      title: 'Actions',
      reference: 'Reference',
      noReference: 'We did not get a reference',
      failed: 'Could not load the actions',
      open: 'In progress',
      applied: 'Done',
      notApplied: 'Had no effect',
      withdrawn: 'Withdrawn, never sent',
      unknown: 'Needs checking',
      conflict: 'Contradictory results, needs checking',
    },
    unavailable: {
      title: 'You cannot start a run now',
      notServed: 'Reliable runs are not turned on here.',
      notEnabled: 'This agent is not set up for reliable runs.',
      notPublished: 'Publish a version first to start a reliable run.',
      notAccepting:
        'New reliable runs are paused. Runs that have started are not affected.',
      formRequired:
        'The workflow has to begin with a form before a reliable run can start.',
      component: 'The node “{{name}}” does not support reliable runs yet.',
      tool: 'The node “{{name}}” uses a tool that is not registered.',
      branch:
        'A branch uses the node “{{name}}”, which does not run on it. Check the branches.',
      graph: 'The workflow of this agent does not support reliable runs yet.',
      failed: 'Could not check whether this agent can run',
    },
    errors: {
      conflict: 'It was already submitted elsewhere. This is the latest state.',
      ended: 'The run has already ended. This is the latest state.',
      expired: 'The time to answer is over, and the run will be cancelled.',
      closed: 'That request did not take effect. You can submit again.',
      revision: 'A new version was just published. Please try again.',
      capacity: 'Too many runs are active. Please try again later.',
      invalid: 'This cannot be accepted. Check it and try again.',
      gone: 'You can no longer see this run.',
      network: 'No connection, so nothing was submitted. Try again later.',
      unknown: 'It was not submitted. Please try again later.',
    },
  },
}

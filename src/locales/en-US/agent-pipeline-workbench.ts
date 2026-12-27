export const pipelineWorkbenchMessages = {
  header: {
    title: 'Pipeline run and logs',
    idleHint:
      'Upload a document to trigger dataflow processing, then review the results in the timeline and output views.',
    lastRunAt: 'Last run {{time}}',
    reset: 'Clear this pipeline’s run history',
    close: 'Close the pipeline workbench',
  },
  workbench: {
    refresh: 'Refresh logs',
    description:
      'Upload a document or fill in the start inputs to run the pipeline, then follow each step to the final output',
    tabs: {
      run: 'Run',
      log: 'Logs',
      output: 'Output',
    },
    stop: 'Stop',
    cancelling: 'Cancelling…',
    timelineTitle: 'Dataflow timeline',
  },
  runPanel: {
    uploadDocument: 'Upload document',
    beginInputsTitle: 'Start inputs',
    beginInputsHint:
      'Upload a document or fill in the fields of the start node. “Start pipeline” saves the canvas, then runs it.',
    start: 'Start pipeline',
    running: 'Running…',
    startFailed: 'Failed to start',
    quickRunTitle: 'Quick run',
    quickRunHint:
      'The start node has no input fields. Upload a sample document to begin.',
    selectSamples: 'Select sample documents',
  },
  outputPanel: {
    title: 'Final output',
    viewResult: 'View result',
    downloadJson: 'Download JSON',
    resultReady: 'The result page is ready for this run.',
    resultMissingDocId:
      'This file was not saved as a document, so its final output can only be viewed here.',
    empty:
      'Nothing to download yet. The final result appears here once the run completes.',
    errorTitle: 'Run error',
  },
  timeline: {
    waiting: 'Submitted. Waiting for run logs.',
    empty: 'No run logs yet. Fill in the start inputs on the Run tab to begin.',
    node: 'Node',
    toolNode: 'Tool node',
    progress: 'Progress',
    runMessages: 'Run messages',
    subtasks: 'Subtasks',
  },
  notices: {
    unconfirmed:
      'The run result is unconfirmed. Refreshing logs will not start another run.',
    missingCanvasForSave:
      'This pipeline could not be found, so it was not saved. Open it again from the list.',
    saveFailed: 'Save failed, so the pipeline cannot start',
    missingCanvasForRun:
      'This pipeline could not be found, so it cannot run. Open it again from the list.',
    tokenizerRequired: 'Add a tokenizer node before starting the pipeline',
    noDownloadableOutput: 'This pipeline has no output to download yet',
    noResult: 'This pipeline has no result to view yet',
    resultMissingDocId:
      'The final output is ready, but the file was not saved as a document, so the result page cannot open yet',
  },
}

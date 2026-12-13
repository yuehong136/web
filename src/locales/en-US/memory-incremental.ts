export const memoryIncrementalMessages = {
  title: 'Incremental batches',
  description: 'Preview source groups, then submit jobs in batches.',
  boundary:
    'Coverage tracks analyzed source versions. Verify facts and relationships across sources, then review and publish candidates manually.',
  manualJobs: 'Review jobs and candidates',
  unsupported:
    'This backend does not advertise incremental maintenance. Existing job review remains available.',
  managedRequired:
    'Incremental maintenance requires a managed memory bank. Use the existing workspace to explicitly register or adopt sources first; this page never activates managed mode.',
  selection: 'Select a bounded source range',
  scope: 'Source scope',
  scopeFields: {
    user: 'User subject ID',
    agent: 'Agent ID',
    session: 'Session ID',
  },
  allValues: 'All values',
  exactValue: 'Exact value',
  emptyExact: 'Empty exact value',
  exactScopeHint:
    'Exact matching preserves spaces. An empty exact value matches an empty value; it does not mean all values.',
  contextEntries: 'Explicit context entry IDs',
  contextHint:
    'Optional: up to 32 current entry IDs. Only their required sources are added as context. An empty list never loads the whole bank.',
  batchSize: 'Source slots per child',
  maxSources: 'Primary version limit',
  inputBudget: 'Input token budget per child',
  outputBudget: 'Output token budget per child',
  invalidNumber: 'Enter an integer from {{min}} to {{max}}.',
  preview: 'Preview sources and coverage',
  previewResult: 'Source preview and current coverage',
  registeredOnly:
    'Counts cover registered, active source versions in this exact scope, not every physical RAW record.',
  currentCounts: 'Current version coverage for these settings',
  snapshotCounts: 'Counts when this plan was selected',
  previewSavedProfile: 'Read current coverage with this plan’s settings',
  snapshotHint:
    'These are saved selection counts. Preview the current range again to read effective coverage after jobs settle.',
  counts: {
    active: 'Active versions',
    covered: 'Analyzed versions',
    inflight: 'In flight',
    blocked: 'Deferred / blocked',
    eligible: 'Eligible versions',
    selected_primary: 'Selected primary versions',
    context: 'Context versions',
  },
  tokenFit:
    'This preview groups sources without reading their bodies. Sources over budget are deferred in full at submission.',
  hasMore:
    'Additional eligible primary versions remain beyond this plan’s limit. Read a new preview explicitly when you are ready for another plan.',
  profile: 'Coverage settings and provenance',
  profileHint:
    'Coverage is bound to the scope, policy, budgets, analyst strategy, model/configuration and explicit context versions. A changed profile can make the same source version eligible again. Batch size and the primary limit only bound this plan.',
  profileIdentity: 'Coverage profile fingerprint',
  model: 'Analysis model',
  strategy: 'Analyst strategy fingerprint',
  config: 'Model configuration fingerprint',
  sourcePlan: 'Planned child source groups ({{count}})',
  childOrdinal: 'Child {{ordinal}}',
  primary_sources: 'Primary versions',
  context_sources: 'Explicit context versions',
  none: 'None',
  noEligible: 'No eligible primary versions selected',
  noEligibleHint:
    'Check analyzed, in-flight and blocked counts, or change the explicit range and budgets. This is not a claim that every physical source has been analyzed.',
  createPlan: 'Save batch plan',
  createBoundary:
    'Saving a plan does not read source text or call the model. Submit jobs separately.',
  creationUnknown:
    'The plan creation result is not yet confirmed. Keep this original request ID and find it on the server; do not create a replacement request.',
  knownRequest: 'Original creation request ID',
  knownBatch: 'Batch plan ID',
  findRequest: 'Find original request',
  repreview: 'Adjust and preview again',
  conflict:
    'The selection, profile or operation conflicts with current state. Read the original record, then preview again where appropriate; do not replace an unconfirmed operation.',
  invalidSelection:
    'This range, context or budget cannot be planned as requested. Adjust the selection and preview again.',
  unknown:
    'Completion is unconfirmed. Keep the original handles and read current state before explicitly retrying the same request.',
  readFailed: 'Unable to read the plan. Check access or retry this read.',
  recentPlans: 'Server batch plans',
  restoreHint:
    'Recent plans are read from the server. Reopening or polling does not submit analysis. Older plans can be opened by ID.',
  noPlans: 'No batch plans found',
  planDetail: 'Selected plan and child jobs',
  planState: 'Orchestration state',
  progressBoundary:
    'Progress counts confirmed analyses in this plan, including valid empty results. Candidates still require review and publication.',
  queue: {
    plan: 'Sources to analyze · {{sources}}  /  Batches · {{jobs}}',
    blocked: 'Blocked sources · {{blocked}}',
    modelFailure: 'The model failed. Check its settings and the job status.',
    budget:
      'The input is too large. Adjust the token budget and preview again.',
    failure:
      'Analysis failed. Check the job details before submitting more work.',
    unknown: 'Refresh the status before submitting any more work.',
    progress: '{{done}} / {{total}} child jobs analyzed',
    attention: 'Needs attention',
    active: 'In progress',
    waiting: 'Awaiting submission',
    analyzed: 'Analyzed',
    canceled: 'Canceled',
    inspect: 'Inspect original job',
    identifiers: 'Plan IDs and status counts',
    batchId: 'Child job ID',
    staleHint:
      'The source or settings changed. Preview the current scope again.',
  },
  progress: {
    planned: 'Planned children',
    created: 'Created children',
    submitted: 'Submitted children',
    running: 'Running children',
    analyzed: 'Analyzed children',
    failed: 'Failed children',
    canceled: 'Canceled children',
    blocked: 'Blocked children',
    pending: 'Pending children',
  },
  runLimit: 'Children per explicit submission',
  submitChildren: 'Submit bounded child jobs',
  retryOriginalRun: 'Retry original submission',
  runBoundary:
    'Submit only the specified number of jobs. Refreshing keeps the same job and operation IDs without resubmitting.',
  runAccepted:
    'The server returned this bounded submission. Inspect each child for queued, unknown, failed or analyzed state; this is not publication.',
  runRecovery:
    'The original submission ID is preserved. Reads do not replay it. An explicit retry uses the same ID and child limit.',
  cancelPlan: 'Cancel unfinished plan and candidates',
  retryCancel: 'Retry original cancellation',
  cancelBoundary:
    'Cancellation must be confirmed by the server and may await actual work draining. Published memory is not undone; publication-stage cleanup is tracked by its original operation.',
  openChild: 'Review original job',
  jobNotCreated:
    'The fixed job ID is reserved; the job has not yet been confirmed created.',
  errorCode: 'Reason code',
  childNotCovered:
    'This child is not confirmed analyzed. Deferred, failed, stale or unknown work must not be counted as completed source coverage.',
  originalHandles: 'Original child handles',
  createHandle: 'Child creation operation',
  discoveryStates: {
    planned: 'Plan saved',
    partial: 'Partly submitted',
    submitted: 'Children submitted',
    running: 'Analysis running',
    settled: 'Execution settled; inspect outcomes',
    canceled: 'Plan canceled',
    stale: 'Plan no longer current',
  },
  batchStates: {
    planned: 'Planned',
    created: 'Job created',
    submitted: 'Analysis submitted',
    running: 'Running',
    analyzed: 'Analysis confirmed',
    failed: 'Failed',
    canceled: 'Canceled',
    blocked: 'Deferred / blocked',
    stale: 'Stale',
    unknown: 'Unconfirmed',
  },
}

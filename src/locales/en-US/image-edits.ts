export const edits = {
  open: 'AI edits',
  intro:
    'Mark changes on the image, review the selected requests and costs, then save your preferred results as new versions.',
  resume: 'Resume edits',
  candidate: 'AI edit candidate',
  history: 'Compare and accept in the artwork’s edit draft.',
  detached:
    'Usage is still available. The draft or candidate has been removed.',
  removeHint:
    'Deleting this record removes the pending candidate. Accepted versions are kept.',
  new: 'New edit draft',
  forkHint:
    'Copy the sources, marks and instructions. Results stay in the original draft. Saving a copy makes no model requests.',
  refresh: 'Refresh tasks',
  usage: 'Draft usage',
  usageScope:
    'All edits in this draft, including retries and discarded results. Source image generation is separate.',
  usageHint:
    'Only recorded requests are counted. A successful response may not be saved or accepted. Check the provider invoice for final charges.',
  settings: 'Edit settings',
  batch: 'Batch tasks',
  task: 'Task {{n}}',
  tools: 'Markup tools',
  canvas: 'Markup canvas',
  source: 'Original',
  after: 'Result',
  tool: {
    pin: 'Pin',
    arrow: 'Arrow',
    box: 'Rectangle',
    brush: 'Brush',
    erase: 'Eraser',
  },
  hide: 'Hide marks',
  show: 'Show marks',
  clear: 'Clear marks',
  width: 'Stroke width',
  limit: 'Mark limit reached. Remove a mark to keep drawing.',
  hidden: 'Show marks to keep editing.',
  more: 'Zoom in',
  less: 'Zoom out',
  hint: {
    pin: 'Click to add a pin. Drag its number to move it.',
    box: 'Drag a box around the area to change.',
    arrow: 'Drag an arrow toward a detail.',
    brush: 'Paint over the target, then add a note.',
  },
  keyboard:
    'Press Enter to add a mark, arrow keys to move, Shift to move faster and Delete to remove.',
  strictHelp: 'Red areas can change. Erase to protect an area.',
  mode: 'Edit scope',
  guide: 'Guide',
  strict: 'Selection only',
  feather: 'Inward feather',
  hardEdge: 'Hard edge',
  maskSize: '{{share}} selected · {{edge}} · Saved at {{size}}',
  strictScope:
    'Draw a box or brush over the area to edit. Pixels outside it are restored from the original.',
  guideScope:
    'Add a note at each location. All marks share one request. Other parts of the image may change.',
  prompt: 'Overall instructions',
  promptHint: 'Keep the label and lettering intact. Soften the light.',
  notes: 'Location notes',
  emptyStrict: 'Define a selection on the image.',
  emptyGuide:
    'Click to mark a location. Without marks, the instructions apply to the whole image.',
  note: 'Note for mark {{n}}',
  usesPrompt: 'Use overall instructions',
  removeMark: 'Remove mark {{n}}',
  noteHint: 'What should change here?',
  switchMode: 'Switch edit scope?',
  switchHint:
    'This removes unsupported pins, arrows or eraser strokes and keeps rectangles and brush strokes. You can undo the switch.',
  noModel: 'Choose a model that supports image editing.',
  pick: 'Select a task to send.',
  unsupported:
    'The model does not support all selected edits. Change the model or selection.',
  missingArea: 'Draw a selection for each selection-only task.',
  missingNote: 'Add overall instructions or a note for every mark.',
  method: {
    mask: 'Masked edit',
    markup: 'Markup',
    whole: 'Full image',
  },
  scope: {
    mask: 'Sends the full image and a mask. Only pixels inside the red area are used.',
    markup:
      'Sends the full image, a separate guide overlay and location notes. Marks guide the model.',
    whole: 'Sends the full image and instructions. All areas may change.',
  },
  check: 'Review inputs and costs',
  proof: 'Input preview for task {{n}}',
  overlap: 'Marks may overlap',
  sends:
    'Up to {{calls}} requests for {{sources}} full images and up to {{outputs}} outputs. Each task is billed separately. Hidden layers and draft history stay private.',
  confirm_unpriced:
    'I agree to pay for actual usage. The total is unavailable before generation.',
  confirm_overlap:
    'I reviewed the overlapping marks. Send them together within each task.',
  confirm_unknown:
    'The previous request may have been charged. Send again even if this incurs another charge.',
  invalid:
    'Task status changed or could not be verified. Close and review again.',
  send: 'Send requests ({{count}})',
  addVersions: 'Add versions',
  versionHint:
    'Room for {{count}} more. Each task uses a complete render. Adding versions does not call the model.',
  chooseVersion: 'Select {{version}}',
  copy: 'Copy marks and instructions from the current task',
  copyHint: 'Marks scale to each image. Check their positions before sending.',
  add: 'Add selected ({{count}})',
  pickCandidate: 'Select candidate {{n}}',
  pickTask: 'Include task {{n}}',
  drop: 'Remove task',
  dropHint:
    'Remove this task from the draft. Accepted versions and usage records will remain.',
  duplicate: 'Duplicate',
  status: {
    waiting: 'Waiting',
    running: 'Generating',
    ready: 'Ready',
    accepted: 'Accepted',
    discarded: 'Discarded',
    failed: 'Failed',
    unknown: 'Unconfirmed',
    cancelled: 'Cancelled',
    removed: 'Removed',
  },
  hintState: {
    waiting:
      'You can cancel before the request starts. Changing the instructions cancels this task.',
    running:
      'Request sent. You can leave and return later. Changes here will not affect this request.',
    failed: 'Review usage and settings before retrying this task.',
    discarded:
      'Candidate discarded. You can revise the instructions and review again.',
    removed: 'Candidate removed. You can review a new request.',
    unknown:
      'The provider may have received and billed this request. The queue stopped. Check usage before resending.',
    cancelled: 'This request was never sent.',
    earlier_unknown:
      'An earlier result is unconfirmed. This request was cancelled before dispatch.',
    draft_changed:
      'Draft changed. The previous task was cancelled before dispatch.',
  },
  protected: 'Pixels outside the selection were restored. Check the edges.',
  advice: 'Check both the marked areas and the rest of the image.',
  changed:
    'The model or instructions changed. Accepting saves the original request shown here as a separate version.',
  newBranch:
    'Accepting creates a flat version and keeps the original. To retain editable layers, generate a background in Resize & arrange.',
  inspect: 'Inspect marks',
  backToCandidate: 'View candidate',
  discard: 'Discard candidate',
  discardHint:
    'You cannot accept this result after discarding it. Existing charges still apply.',
  original: 'Save original request',
  originalHint:
    'Save the result of the earlier request as a new version. Recent changes will not be applied to it.',
  accept: 'Accept as new version',
  adopted: 'Saved as a new version. Duplicate the task to try another edit.',
  openVersion: 'Open new version',
  cancel: 'Cancel task',
  retry: 'Retry this task only',
  acceptSelected: 'Accept selected ({{count}})',
  working: 'In progress ({{count}})',
  cancelBatch: 'Cancel waiting ({{count}})',
  review: 'Review inputs ({{count}})',
  groupHint: 'Select candidates below to accept them together.',
  again: 'Select tasks to send or duplicate a task to try another change.',
}

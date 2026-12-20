import { series, seriesErrors } from './image-series'
import { edits } from './image-edits'
import { template } from './image-templates'
import { layout } from './image-layouts'

export const work = {
  series,
  template,
  layout,
  edits,
  shelves: 'Studio views',
  recent: 'Recent',
  library: 'My artworks',
  versions: 'Version history',
  allVersions: 'All versions',
  import: 'Import as artwork',
  editLayers: 'Edit layers',
  linking: 'Linking artwork',
  importError:
    'Could not import. Save the batch independently or refresh and try again.',
  untitled: 'Untitled artwork',
  branchFrom: 'Branch from {{title}} · {{version}}',
  newRootIn: 'New idea in {{title}}',
  detach: 'Keep inputs and start a new artwork',
  versionCount: '{{count}} versions',
  primary: 'Primary',
  starred: 'Starred',
  filters: 'Filter artworks',
  search: 'Search artwork titles',
  origin: 'Source',
  model: 'All models',
  from: {
    all: 'All sources',
    studio: 'Studio',
    chat: 'Chat',
  },
  since: 'From',
  until: 'Through',
  clear: 'Clear filters',
  dateError:
    'Choose valid dates. The end date must be on or after the start date.',
  noResults: 'No works match these filters',
  changed: 'Changes available. Refresh to view',
  loadError: 'Could not load artwork.',
  empty: 'Explore more than one direction',
  emptyHint:
    'New images appear here automatically. Import a saved image from Recent to start with an earlier result.',
  toRecent: 'View recent images',
  operation: {
    generate: 'Generated',
    edit: 'Edited',
    mask: 'Inpainted',
    split: 'Split layers',
    compose: 'Composed',
    import: 'Imported',
  },
  childrenOf: 'Branches of V{{number}}',
  parentRemoved: 'Parent removed',
  parent: 'From V{{number}}',
  toParent: 'View parent',
  branches: 'Branches · {{count}}',
  newer: 'Show newer versions',
  older: 'Show older versions',
  image: 'Selected version',
  batchUnavailable: 'The source batch is unavailable or has been removed.',
  noPreview: 'No preview available',
  filesOnly:
    'The files lack reliable placement data or exceed editing limits. You can still view and download them individually.',
  local: 'Layer edits only. No image model was used.',
  continue: 'Create from this',
  use: {
    base: 'Edit this version',
    mask: 'Paint a selection',
    reference: 'Add as reference',
    split: 'Split into layers',
    root: 'New idea in this artwork',
  },
  title: 'Artwork title',
  rename: 'Rename artwork',
  saveTitle: 'Save title',
  pin: 'Set as primary',
  unpin: 'Clear primary',
  pinned: 'Set as primary',
  unpinned: 'Primary cleared. The latest preview is now the cover.',
  star: 'Star version',
  unstar: 'Unstar version',
  export: 'Export PNG',
  exported: 'PNG download started',
  saveVersion: 'Save version',
  saved: 'New version saved. The original is unchanged.',
  removed: 'Version removed',
  more: 'More artwork actions',
  deleteVersion: 'Delete this version',
  deleteWork: 'Delete artwork',
  impact:
    'Versions affected · {{versions}}. Related artworks · {{related_artworks}}. Children · {{children}}. Chats · {{chats}}. Videos · {{videos}}. Pending · {{pending_tasks}}.',
  retain:
    'Saved batches and conversations will remain. Files used elsewhere are kept.',
  versionImpact:
    'This cannot be undone. Child versions will keep a marker for their deleted parent.',
  workImpact:
    'All versions and stars for this artwork will be removed. This cannot be undone.',
  studioHint:
    'Choose a version to continue from. Layer edits are saved in a new version.',
  rendering: 'Rendering without an image model…',
  compareHint: 'Choose another version below to compare',
  unsaved: 'Unsaved layer edits · Saving a version uses no image credits',
  noVersions: 'No versions in this artwork',
  discard: 'Discard unsaved changes?',
  discardHint: 'You will lose these edits. Saved versions will stay intact.',
  discardConfirm: 'Discard changes',
  canvas: 'Editing canvas',
  undo: 'Undo',
  redo: 'Redo',
  reset: 'Reset all layers',
  pan: 'Pan canvas',
  smaller: 'Zoom out',
  larger: 'Zoom in',
  fit: 'Fit to window',
  actualSize: 'View at actual size (100%)',
  nudge:
    'Drag layers and handles to move or resize. Arrow keys nudge by 1 px, Shift by 10 px.',
  panTip: 'Drag to pan. Turn off panning to edit layers.',
  previews: 'Loading layers {{count}} / {{total}}',
  layerList: 'Layers',
  useSuggestion: 'Use detected text',
  suggestionUnavailable: 'Detected text is unavailable. You can type it in.',
  recognition:
    'If the model detects text, the artwork will keep a private plain-text suggestion. The original layer stays intact.',
  recognitionOff:
    'The model will receive the recognition option. Text suggestions are unavailable for this account.',
  reorder: 'Reorder “{{layer}}”',
  orderKeys:
    'Press Space to start sorting, arrow keys to move, Space to drop or Escape to cancel.',
  orderPosition:
    'Position {{position}} of {{total}} movable layers from the top',
  orderCanceled: 'Layer reordering canceled',
  previewError: 'Some previews failed. Retry them in the Layers panel.',
  hide: 'Hide {{layer}}',
  show: 'Show {{layer}}',
  up: 'Move forward',
  down: 'Move backward',
  opacity: 'Opacity',
  lockedBase:
    'Background position is locked. You can hide it or change its opacity.',
  position: 'Transform',
  link: 'Lock aspect ratio',
  resetPosition: 'Reset transform',
  dx: 'Offset X (px)',
  dy: 'Offset Y (px)',
  width: 'Width (%)',
  height: 'Height (%)',
  angle: 'Angle (°)',
  rotation: 'Rotate layer',
  replaceText: 'Replace with text',
  editText: 'Edit text',
  editTextHint:
    'Compare the current text on the left with the new preview on the right. Applying keeps saved versions intact.',
  textHint:
    'Compare the original on the left with the export preview on the right. Applying replaces this whole layer with text. You can restore the original.',
  preview: 'Preview text',
  raster: 'Original layer',
  rasterHint:
    'Restore the original image. New template text has a transparent source, so restoring it clears the text. You can undo this.',
  content: 'Enter text. Line breaks are preserved.',
  font: 'Font',
  color: 'Text color',
  align: 'Text alignment',
  left: 'Align left',
  center: 'Center',
  right: 'Align right',
  fontSize: 'Font size (px)',
  lineHeight: 'Line height (px)',
  applyText: 'Apply text',
  errors: {
    ...seriesErrors,
    text_overlap:
      'Text overlaps a protected object or other text. Move it or scale it down.',
    template_changed:
      'The layout changed. Recreate the template from its original version.',
    template_locked:
      'This property is locked. Adjust it on the original version.',
    template_source:
      'Choose valid text layers or create a template from a regular layout.',
    template_limit:
      'This artwork has 50 templates. Delete an unused one first.',
    template_in_use:
      'A personal template uses this asset. Delete the linked template in My templates first.',

    edit_unsupported:
      'Change the selection or choose a model that supports this edit.',
    note_required: 'Add a note for each mark or provide overall instructions.',
    prompt_required: 'Add overall instructions.',
    selection_empty: 'Empty selection. Draw a box or brush over an area.',
    selection_full:
      'Leave some of the image unselected or use a full-image edit.',
    edit_size:
      'This size is unsupported. Selection-only edits need a full-size source and cannot be scaled.',
    edit_complete:
      'This task already has a result or is running. Check its status or duplicate it.',
    edit_export_required:
      'Render the complete version before adding it to the edit.',
    edit_run_active: 'Wait for your active edit batch to finish.',
    already_dispatched: 'The request was sent and can no longer be cancelled.',
    selection_mismatch:
      'The result size does not match the selection. It cannot be composited safely.',
    plan_expired: 'Approval expired. Review the request again.',
    plan_changed:
      'The model, price or input changed. Review the request again.',
    candidate_unavailable: 'The candidate is unavailable. Refresh tasks.',
    model_unavailable: 'This model is unavailable. Choose another.',
    draft_limit: 'Draft limit reached. Delete an unused draft first.',
    text_overflow:
      'Text does not fit. Try smaller type, a different line height or explicit line breaks.',
    font_unavailable: 'No matching font is available. Keep the original layer.',
    unsupported_glyph:
      'This font is missing some characters. Choose another font or keep the original.',
    artwork_busy:
      'A generation or render is still in progress. Refresh after it finishes.',
    primary_in_use: 'Clear the primary image or choose another version first.',
    immutable_layer_source:
      'Sources or canvas no longer match. Reopen this version.',
    render_failed: 'Rendering failed. Your version is safe. Retry the export.',
    source_unavailable: 'A source file is unavailable.',
    invalid_geometry: 'Image dimensions do not match the original layer.',
    over_budget: 'The image or layers exceed editing limits.',
    files_only: 'These files cannot be stacked reliably.',
    export_required: 'Export the full image first.',
    render_timeout:
      'Rendering is taking longer than expected. Check back shortly.',
    invalid_image_request: 'Check the version settings and try again.',
    invalid_version_file: 'Choose a complete version image.',
    gone: 'This artwork or version is unavailable.',
    stale:
      'This artwork changed elsewhere. Review the latest version before confirming again.',
    readOnly: 'Read-only mode',
    conflict:
      'This change conflicts with the current version. Refresh and try again.',
    failed: 'Could not complete the action. Try again.',
  },
}

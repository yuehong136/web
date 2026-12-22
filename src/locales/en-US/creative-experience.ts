export const experienceLabels = {
  xpOverlaps: 'Keyframes overlap at {{frames}}. Try a longer shot.',
  xpFromMessage: 'In your message',
  xpTrialExample: 'Example length · editable',
  xpVerify: 'Check this turn’s skill',
  xpReceived:
    'The request matched its version receipt. Check the answer against the skill below.',
  xpSelection:
    'You can inspect the selected version. There is no receipt confirming it was included in this request.',
  xpProofOnly: 'Read only · No model calls or project changes',
  xpFrameTrial:
    'Frame numbers start at 0. This checks the camera recipe, not whether the subject stops in the footage.',
  xpTailChanges: 'Framing changes in the final interval',
  xpTailFixed: 'Framing stays fixed for {{n}} frames ({{first}}–{{last}})',
  xpPinMismatch:
    'Could not verify the skill contents. Check the version again.',
  transfer_retired:
    'This skill has been disabled. Return to the project to view your cut.',
  transfer_invalid:
    'This preview link is unavailable. Select the skill and destination again in the original tab.',
  transfer_outdated:
    'The destination changed. Open the latest cut or reselect a shot or layer in the original tab.',
  xpSearchTargets: 'Search name or number',
  xpNoTarget: 'No matching targets.',
  xpTransfer: 'Try in another project',
  xpChoose: 'Choose a project or branch',
  xpTargetShot: 'Choose a shot',
  xpTargetTitle: 'Choose a title layer',
  xpInNew: 'Preview in a new tab',
  xpSend:
    'Use the saved v{{n}} recipe with the new project’s media and text. Opening the preview never renders or saves a take.',
  xpEmptyBranch: 'No other branches have shots or boards to try.',
  xpFirstRange:
    'Preview the first {{n}} frames. Adjust the range in the destination.',
  xpDestination: '{{name}} · Revision {{n}}',
  xpRevisit: 'Change project',
  xpPick: 'Preview {{name}} in a new tab',
  xpExtraMotion: 'Adds another move to a camera take.',
  transfer_unavailable:
    'Version or target unavailable. Check shot length, layer visibility and locks.',
  xpTimes: 'Frames',
  xpTrySpan: 'Test length in frames',
  xpExact: 'From frame zero · Cut unchanged',
  xpFitAt: 'Try {{n}} frames',
  xpRejected: 'Enter 2–288 frames.',
  xpMapRows: 'Full map · 2–288 frames',
  xpPtFocus: 'Anchor {{x}}% · {{y}}%',
  xpNoFits:
    'All lengths from 2 to 288 frames have collisions. Edit the recipe.',
  xpKit: 'Export kit',
  xpBundle: 'Skill kit · v{{n}}',
  xpSafety:
    'Review the name and text in the saved recipe. Media, account details and trial adjustments stay in Studio.',
  xpManual:
    'Requests manual use in Codex and Claude Code. Other hosts may ignore these settings. No scripts included.',
  xpKitLanguage: 'Guide language',
  xpKitFiles: 'Included files',
  xpGuide: 'Guide',
  xpRecipe: 'Recipe',
  xpPolicy: 'Policy',
  xpKitGet: 'Download ZIP',
  xpKitHash: 'Verify files',
  xpKitOk: 'Download verified',
  xpLayouts: 'Layouts · {{n}}',
  xpReadOnly: 'Viewing v{{n}} · Read only',
  xpBypass: 'Source · Skill bypassed',
  xpOff: 'Off',
  xpPrevious: 'Prior v{{n}}',
  xpCurrent: 'Current v{{n}}',
  xpLocal: 'Preview · 0 model calls',
  xpSpan: '{{n}} f',
  xpCompare: 'Compare',
  xpEnd: 'End comparison',
  xpSeePrevious: 'Hold for prior',
  xpSeeSource: 'Hold for source',
  xpSeeCurrent: 'Hold for current',
  xpNoPrior: 'No prior version is available here.',
  xpCannotCompare:
    'v{{n}} does not fit this range, these settings or this title option.',
  xpOutcomes: 'My local takes in this project',
  xpVersion: 'Version',
  xpDone: 'Done / Approved',
  xpModified: 'Tuned',
  xpUsed: 'In cut',
  xpUnknown: 'Unknown',
  xpAdoption:
    'Tuned takes use custom settings. In cut counts outputs on this saved cut.',
  xpTitleHelp: 'Matching text alone cannot confirm adoption.',
  xpReturn: 'Back to current preview',
  xpCenter: 'Center framing',
  xpCropX: 'Horizontal framing',
  xpCropY: 'Vertical framing',
  xpCropHelp:
    'Drag the dashed frame. The solid box shows the current view. Framing applies to this take only.',
  xpSourceCrop: 'The {{value}}% source offset stays with this take.',
  camera_crop_fit: 'Reframing is only available for camera moves with Fill.',
  xpDouble:
    'This take already moves. Preview adds a second move. Select the original to avoid stacking.',
  xpCapture: 'Extract the selected move',
  xpCaptureHint:
    'Only framing and timing carry over. Media stays in this project. Nothing is shared automatically.',
  xpInCut: 'Used in the cut',
  xpDraftExists:
    'A draft or version is open here. Return to the library before extracting this move.',
  xpReplaying:
    'Replay all {{frames}} frames on the original input so the move is applied once.',
  xpTrimmed: 'This cut uses source frames {{first}}–{{last}}, counting from 0.',
  xpPoints: '{{n}} keyframes',
  xpAdjusted: 'Captured at {{strength}}% strength',
  xpMakeDraft: 'Create private draft',
  xpSeedName: 'My camera move',
  xpRecovered: 'From the selected take',
  skill_capture_unavailable:
    'Select a locally rendered camera take on the saved cut.',
  skill_export_unsupported: 'Use a current camera or title skill you own.',
} as const

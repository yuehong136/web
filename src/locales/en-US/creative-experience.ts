export const experienceLabels = {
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

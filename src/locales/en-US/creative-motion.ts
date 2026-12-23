export const motionLabels = {
  pgWalkAI: 'AI walk · Kimodo',
  pgSequence: 'Block a performance',
  pgRetime: 'Retime handoff only',
  pgMoves: 'Moves',
  pgMotionTools: 'Motion director',
  pgNewWalk: 'Generate a walk',
  pgNewBlock: 'Direct an action',
  pgShiftGrip: 'Edit handoff',
  pgWalkPrompt:
    'Lead with the right foot. Walk 80 cm, stop at the plinth and look down. Leave the astrolabe on its stand.',
  pgBlockPrompt:
    'Start standing still. Look at the instrument, reach with the left hand, make contact at local frame 32, pause, then lift and turn slightly.',
  pgDelayPrompt:
    'Change only the handoff in this range. Hesitate, delaying both contact and lift by {{n}} frames.',
  pgWalkScope:
    'GPT directs the footfalls. Kimodo generates a local gait for this rig. Camera and lighting stay fixed.',
  pgBlockScope:
    'The director sets body motion and contacts for local solving. Camera and lighting stay fixed.',
  pgHandScope:
    'Only the reaching arm and handoff timing can change. Footsteps, camera and motion outside the range stay fixed.',
  pgWalkNeeds: 'Choose a whole 60–144 frame shot and unlock the lower body.',
  pgHandNeeds:
    'Include the complete handoff and unlock the reaching arm. Select up to 48 frames.',
  pgWaitingMotion: 'Direction saved · Waiting for local inference',
  pgSampling: 'Generating gait with Kimodo',
  pgMapping: 'Retargeting and checking contacts',
  pgResumeLocal: 'Resume locally',
  pgPaidDone: 'Usage recorded. Resuming runs only the local motion model.',
  locomotion_interrupted:
    'Local generation stopped. The motion parameters are safe.',
  locomotion_unavailable:
    'The local motion model is unavailable. Check the installation or use the move library.',
  motion_infeasible:
    'This motion does not fit. Check duration, joint mapping, contacts and track locks.',
  pgGaitSummary: '{{n}} steps · {{samples}} samples → {{frames}} frames',
  pgMappingLimits: '{{n}} tracks reached joint limits',
  pgMotionSeed: 'Seed {{n}}',
  pgGripShift: 'Touch {{from}} → {{to}} f',
  pgTouchAt: 'Touch {{from}} · Lift {{to}}',
  pgPlantL: 'Left foot',
  pgPlantR: 'Right foot',
  pgPalm: 'Palm',
  pgAnchorNative: 'Blender · Peak anchor error',
  pgAnchorRow: '{{n}} frames · {{mm}} mm',
  pgNumericScope:
    'Local inference receives only travel, first foot, sample count and seed. Audition the result before applying it.',
}

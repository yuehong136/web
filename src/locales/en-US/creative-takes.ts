export const takeLabels = {
  pgTakes: 'Two takes',
  pgTakesTip: 'Same camera, same footsteps. Compare, then keep one',
  pgTakesInfo:
    'Both takes share the camera, light and footsteps. Only the acting above the feet differs. Watch them, then keep one.',
  pgTakeMove: 'Action',
  pgTakeFeet: 'Footsteps',
  pgTakeFeetSource: 'Keep this shot’s footsteps',
  pgTakeFeetNew: 'One new set for both takes',
  pgTakeName: 'Name of take {{side}}',
  pgTakeCalm: 'Restrained',
  pgTakeCalmNote: 'Holds back, eyes lowered, little movement.',
  pgTakeUrgent: 'Urgent',
  pgTakeUrgentNote: 'Leans in, chin up, hair and sash swing out.',
  pgTakesMake: 'Make both takes',
  pgTakesFree: 'Calculated on this machine. No model call and no charge.',
  pgTakesFixedSource:
    'Camera and light are locked. Footsteps come from the shot.',
  pgTakesFixedNew:
    'Camera and light are locked. Both takes share one new set of footsteps.',
  pgTakesEnter: 'Compare side by side',
  pgTakesEnterOne: 'Watch take {{side}} first',
  pgTakesPick:
    'Watch first, then keep one. The edit changes only when you apply it.',
  pgTakesWait:
    'You can watch a take as soon as it is done. The other is unaffected.',
  pgTakesClosed:
    'The shot or version has changed. This pair can be read but no longer chosen or applied.',
  pgTakesGap: 'Where they differ most',
  pgTakesAt: 'frame {{frame}}',
  pgTakesAlike:
    'The takes are almost the same. Change the intensity and make them again.',
  pgTakesLeave: 'Leave comparison',
  pgGazeWhen: 'Eyes on the prop',
  pgGazeEarly: 'All the way',
  pgGazeStop: 'On arrival',
  pgGazeLate: 'After the stop',
  pgTakesStops: 'The last step lands at frame {{n}}.',
  pgTakeBase: 'Original',
  pgTakeBoth: 'Side by side',
  pgTakeKeep: 'Keep this take',
  pgTakeSwitch: 'Keep this one instead',
  pgTakeKept: 'Kept',
  pgTakePaused: 'Interrupted',
  pgTakePausedHelp:
    'Its settings are saved. Continue this take without affecting the other.',
  pgTakeResume: 'Continue, no model call',
  pgTakeAdopt: 'Apply {{name}}',
  pgTakeRender: 'Render this take first',
  pgTakeFrom: 'From take {{name}}',
  take_not_chosen:
    'This take has not been kept. Keep it under Two takes, then apply it.',
  choice_changed:
    'Another page just changed the choice. It is up to date now. Please confirm again.',
  feet_missing:
    'This shot has no footsteps yet. Use one new set for both takes.',
  feet_mismatch:
    'The footsteps of this shot do not fit the action. Pick another action, or use one new set for both takes.',
  take_unchanged:
    'This take would match the original shot. Say it differently or change the strength, then try again.',
  takes_identical:
    'Both takes would be identical. Change the intensity of one of them.',
  pgTakesInfoWalk:
    'Both takes share the camera, light and footsteps. The local walking model samples the body once for each take.',
  pgTakeSource: 'Body movement',
  pgTakePreset: 'Preset movement',
  pgTakeKimodo: 'Real walk (Kimodo)',
  pgTakesFreeWalk:
    'Made one after the other on this machine, about half a minute each when it is idle. No paid model call and no charge.',
  pgTakeQueued: 'Waiting for this machine. Takes are made one at a time',
  pgTakePausedWalk:
    'Its footsteps and seed are saved. Continuing gives the same movement as an uninterrupted run and leaves the other take alone. If it keeps stopping, close programs that use the processor.',
  pgTakesWay: 'Who decides the acting',
  pgTakesAsk: 'One sentence',
  pgTakesGive: 'Set by hand',
  pgTakesGoal: 'Describe the two takes',
  pgTakesExample:
    'For example, one restrained, looking up only once still; one urgent, eyes on the prop all the way',
  pgTakesAskInfo:
    'Say it in one sentence and the director plans two ways to act it. Both share the camera, light and footsteps.',
  pgTakesAskMake: 'Ask for two takes',
  pgTakesCost:
    'After you confirm: 1 model call, then 2 takes calculated on this machine.',
  pgTakesKeepFeet:
    'Footsteps come from the shot. Stride, leading foot and stop stay the same.',
  pgTakesSooner:
    'For an earlier stop, use "One new set for both takes" instead.',
  pgTakesReview: 'Check the direction for both takes',
  pgTakesCall:
    '{{model}} will receive this sentence, the current curves and settings of the allowed tracks, and the set and prop. It returns both takes at once.',
  pgTakesOnce: '1 model call, 2 takes calculated here',
  pgTakesCharge:
    'Up to {{n}} output tokens, billed by usage. Calculating the takes and continuing an interrupted one never call the model again.',
  pgTakesUsed: '{{model}} · 1 call',
  pgAskWaits: 'About to call the model',
  pgAskWaitsHelp: 'Nothing has been sent. Cancelling now is free.',
  pgAskRuns: 'Planning both takes',
  pgAskRunsHelp:
    'The request is out and cannot be withdrawn. Once it is answered, each take is made on this machine.',
  pgAskNone:
    'Neither take was made and the shot is unchanged. Asking again is another model call.',
  pgAskCancelled: 'The request was never sent. No charge.',
  pgAskAgain: 'Describe it again',
}

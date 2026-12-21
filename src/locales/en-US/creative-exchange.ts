export const exchangeLabels = {
  exTitle: 'Editor handoff',
  exOpen: 'Send to an editor',
  exHelp: 'Editor ZIP, OpenUSD cameras and returned cuts',
  exMode: 'Handoff mode',
  exOut: 'Prepare',
  exIn: 'Receive edit',
  exFiles: 'Relink media',
  exKit: 'Editor ZIP',
  exMake: 'Build editor ZIP',
  exAgain: 'Build again',
  exDownload: 'Download editor ZIP',
  exTool: 'Get Blender tool',
  exPrep: 'Prepare v{{n}}',
  exNumber: 'Handoff for v{{n}}',
  exRange: '{{shots}} shots · {{time}} · 24 fps',
  exShot: 'Choose a shot',
  exWhere: 'Shot {{n}} · {{title}}',
  exFrame: 'Framing preview frame',
  exRef: 'Reference framing',
  exCamera: 'Camera guide for this shot',
  exNone: 'No camera guide',
  exRig: '2D camera guides · {{n}} shots',
  exPath:
    'Scrub to see the crop. The camera is a guide and leaves the picture unchanged.',
  exNoRig: 'Save a camera move in Trials to attach a framing guide here.',
  exBound: 'Has a camera guide',
  exParts: 'In this kit',
  exPrivacy:
    'Includes framed cuts, shot names and a reference movie with any mix and subtitles. Originals, unused takes and comments stay private.',
  exGuide: 'Edit in Blender',
  exScript:
    'Open the cairvo.py downloaded here in the Blender 5.3.1 Text Editor and run it once. Never run scripts supplied by other people.',
  exOp: 'Use File → Import → Cairvo Studio and select the ZIP. Keep the new media folder beside it.',
  exRound:
    'Change picture cuts or order. Use File → Export → Cairvo Studio to create a JSON file.',
  exUSD:
    'shots.usda carries the original shot IDs and frame ranges. Assigned 2D camera guides also appear in a separate Framing scene.',
  exWarning:
    'Only picture order, source in-points and durations return. Keep every strip exactly once with no gaps. Guide audio is fixed. Transitions, retiming and new media cannot return.',
  exDrop: 'Drop a JSON file from Blender',
  exSelect: 'Choose return file',
  exOne:
    'One JSON file up to 1 MiB. Review the source version and changes before trying the edit.',
  exValidating: 'Checking the kit against this version…',
  exSource: 'Matches v{{n}}',
  exChanges: 'Returned edit',
  exEdit: 'Try returned edit',
  exKeep:
    'Saved versions stay intact. You can undo the edit or save a new version.',
  exAudio: '{{n}} audio regions keep their timing',
  exShift: '{{n}} lines move with the picture',
  exNoDiff: 'This cut already matches the current version.',
  exOther: 'Choose another file',
  exRelinkHelp:
    'These files are used in the current cut. Choose the same original to restore a verified link without moving picture or sound.',
  exUsed: '{{n}} uses',
  exSources: '{{n}} sources',
  exFilter: 'Find by filename or checksum',
  exEmpty: 'No matching sources',
  exNote:
    'The guide mix does not follow picture edits. Check audio sync after returning to Studio.',
  exWorking:
    'Rendering · Close this window and download from export history later',
  exNewer: 'Load the latest version before preparing a handoff.',
  exPending: 'Wait for the active package to finish.',
  exchange_file:
    'Choose a Cairvo edit JSON exported from Blender, up to 1 MiB.',
  exchange_camera: 'The shot or camera changed. Select it again.',
  exchange_package:
    'This return does not match its receipt. Export from the original kit.',
  exchange_stale:
    'This kit came from a different version. Your work is safe. Prepare a new kit from this version.',
  exchange_handles: 'A trim extends beyond the supplied video.',
  exchange_gap:
    'There is a gap or overlap. Start at frame 1 in Blender and keep shots contiguous.',
  exchange_identity:
    'A strip is missing or duplicated. Keep each original strip exactly once.',
  exchange_dialogue: 'This edit cuts off dialogue. Extend the affected shot.',
  exchange_sequence:
    'Keep episodes and scenes contiguous and the cut within 30 minutes.',
} as const

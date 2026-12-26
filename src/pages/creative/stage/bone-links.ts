import type { Joint } from '@/api/creative-performance'

// Which joints the skeleton overlay joins with a line.
export const links: [Joint, Joint][] = [
  ['Hips', 'Spine2'],
  ['Spine2', 'Neck'],
  ['Neck', 'Head'],
  ['Head', 'Pony'],
  ['LeftShoulder', 'Scarf'],
  ['Spine2', 'LeftShoulder'],
  ['LeftShoulder', 'LeftArm'],
  ['LeftArm', 'LeftForeArm'],
  ['LeftForeArm', 'LeftHand'],
  ['Spine2', 'RightShoulder'],
  ['RightShoulder', 'RightArm'],
  ['RightArm', 'RightForeArm'],
  ['RightForeArm', 'RightHand'],
  ['Hips', 'LeftUpLeg'],
  ['LeftUpLeg', 'LeftLeg'],
  ['LeftLeg', 'LeftFoot'],
  ['Hips', 'RightUpLeg'],
  ['RightUpLeg', 'RightLeg'],
  ['RightLeg', 'RightFoot'],
]

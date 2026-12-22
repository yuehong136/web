import type {
  SkillBuiltin,
  SkillCamera,
  SkillCard,
  SkillControls,
  SkillEdition,
  SkillPackage,
  SkillRecipe,
  SkillStats,
} from '@/api/creative-recipes'
import type { ShootModel, ShootRoute } from '@/api/creative-shoots'
import type { CapturedMove } from '@/api/creative-experience'
import type { Subject } from './direction'
import type { Aim, Window } from './take-window'
import type { Label } from './common'
import { cameraOffsets } from '@/api/creative-offsets'

export const starterLabels: Record<SkillBuiltin, Label> = {
  push: 'skPush',
  reveal: 'skReveal',
  drift: 'skDrift',
  cover: 'skCover',
  choreo: 'skChoreo',
  variations: 'skVariations',
  relight: 'skRelight',
  animate: 'skAnimate',
}
export const toolLabels: Record<SkillRecipe['tool'], Label> = {
  'camera/1': 'skCamera',
  'title/1': 'skType',
  'choreo/1': 'skPath',
  'ideas/1': 'skIdeas',
  'look/1': 'skLook',
  'animate/1': 'skVideo',
}
export function stampedLabel(skill: { id: string; tool: SkillRecipe['tool'] }) {
  return Object.hasOwn(starterLabels, skill.id)
    ? starterLabels[skill.id as SkillBuiltin]
    : toolLabels[skill.tool]
}
export const tools = Object.keys(toolLabels) as SkillRecipe['tool'][]
export type Entry = {
  id: string
  card?: SkillCard
  package: SkillPackage
  needsBinding?: boolean
  evidence?: SkillStats
}
export type EditSkill = {
  seed: SkillPackage
  base?: SkillCard
  proposal?: SkillCamera
  recovered?: { result: CapturedMove; plate: Subject }
  model: string | null
  visibility: SkillEdition['visibility']
  fresh: boolean
}
export type Knobs = SkillControls & {
  crop?: number
  value: string
  model?: string
  variant: number
}
export function controls(): SkillControls {
  return { mirror: false, reverse: false, strength: 100 }
}
export function initialKnobs(source: Subject, recipe: SkillRecipe): Knobs {
  return {
    ...controls(),
    variant: 0,
    value: recipe.tool === 'title/1' ? (source.layer?.text ?? '') : '',
  }
}

export function requiredRole(recipe: SkillRecipe): ShootRoute | undefined {
  switch (recipe.tool) {
    case 'look/1':
      return 'whole'
    case 'animate/1':
      return 'first'
    case 'ideas/1':
    case 'choreo/1':
      return 'ideas'
    default:
      return undefined
  }
}
export function supporting(models: ShootModel[], recipe: SkillRecipe) {
  const role = requiredRole(recipe)
  return role ? models.filter((m) => m.routes.includes(role)) : []
}
export function disclosure(recipe: SkillRecipe): Label {
  if (!('guide' in recipe)) return 'skOnDevice'
  return recipe.tool === 'look/1' || recipe.tool === 'animate/1'
    ? 'skSendsFrame'
    : 'skSendsBrief'
}
export function outputLabel(recipe: SkillRecipe): Label {
  return (
    {
      'camera/1': 'skMovie',
      'title/1': 'skBoard',
      'choreo/1': 'skEditableMove',
      'ideas/1': 'skIdeasOut',
      'look/1': 'skImage',
      'animate/1': 'skMovie',
    } as const
  )[recipe.tool]
}
export function compatible(recipe: SkillRecipe, source: Subject) {
  if (recipe.tool === 'title/1') return source.layer?.kind === 'text'
  if (recipe.tool === 'camera/1' || recipe.tool === 'choreo/1')
    return !!source.clip
  if (recipe.tool === 'animate/1')
    return !!source.clip && source.size[0] !== source.size[1]
  return !!source.asset
}

// Match the server's integer half-up conversion. Reverse at the destination
// frame rate, not in fractional time, so the footage plays exactly backwards.
export function projectMove(
  recipe: SkillCamera,
  settings: SkillControls,
  range: Pick<Window, 'start' | 'end'>,
): { keys: Aim[]; problem?: Label } {
  const span = range.end - range.start - 1
  if (span < 1) return { keys: [], problem: 'frame_range' }
  const offsets = cameraOffsets(recipe, span)
  if (!offsets) return { keys: [], problem: 'skill_hold_fit' }
  const keys = recipe.points.map((p, i) => {
    const frame = offsets[i]
    return {
      at: range.start + (settings.reverse ? span - frame : frame),
      x: settings.mirror ? 1000 - p.x : p.x,
      y: p.y,
      zoom: 100 + Math.floor(((p.zoom - 100) * settings.strength + 50) / 100),
    }
  })
  if (keys.some((k) => k.zoom > 250)) return { keys: [], problem: 'skill_zoom' }
  if (new Set(keys.map((k) => k.at)).size !== keys.length)
    return { keys: [], problem: 'skill_collision' }
  return { keys: settings.reverse ? keys.reverse() : keys }
}
export function recordMove(keys: Aim[]): SkillCamera {
  const start = keys[0].at,
    span = keys[keys.length - 1].at - start
  if (!span) throw new Error('frame_range')
  return {
    tool: 'camera/1',
    points: keys.map((k) => ({
      ...k,
      at: Math.round(((k.at - start) * 10000) / span),
    })),
  }
}

export function fillTitles(recipe: SkillRecipe, text: string) {
  // A function keeps replacement patterns like "$&" literal.
  return recipe.tool === 'title/1'
    ? recipe.patterns.map((p) => p.replace('{text}', () => text.trim()))
    : []
}

export function motionPreview(
  recipe: SkillRecipe,
  knobs: Knobs,
  source: Subject,
  range: Pick<Window, 'start' | 'end'>,
) {
  const fits = compatible(recipe, source)
  const { keys, problem } =
    recipe.tool === 'camera/1' && fits
      ? projectMove(recipe, knobs, range)
      : { keys: [] }
  const titles = fits ? fillTitles(recipe, knobs.value) : []
  const error: Label | undefined = !fits
    ? 'skDifferentTarget'
    : source.locked
      ? 'placement_locked'
      : problem ||
        (recipe.tool !== 'camera/1' && !knobs.value.trim()
          ? 'skill_value'
          : titles.some((v) => v.length > 280 || v.split('\n').length > 11)
            ? 'skill_fit'
            : ['animate/1', 'choreo/1'].includes(recipe.tool) &&
                range.end - range.start < 2
              ? 'frame_range'
              : undefined)
  return {
    fits,
    keys,
    titles,
    error,
    caption: titles[knobs.variant] ?? titles[0],
  }
}

export function makeEdition(
  pack: SkillPackage,
  base?: SkillCard,
  model: string | null = null,
): EditSkill {
  return {
    seed: pack,
    base: base?.mine ? base : undefined,
    fresh: !base?.mine,
    model,
    visibility: base?.mine && base.visibility === 'team' ? 'team' : 'private',
  }
}
export function pack(title: string, recipe: SkillRecipe): SkillPackage {
  return { schema_version: 'cairvo-skill/1', title, recipe }
}
export function demoRecipe(
  tool: SkillRecipe['tool'],
  current: SkillRecipe,
): SkillRecipe {
  if (current.tool === tool) return current
  if (tool === 'camera/1')
    return {
      tool,
      points: [
        { at: 0, x: 500, y: 500, zoom: 100 },
        { at: 10000, x: 500, y: 500, zoom: 125 },
      ],
    }
  if (tool === 'title/1') return { tool, patterns: ['「{text}」'] }
  // Changing the recipient never transfers fixed text from a different tool.
  return { tool, guide: '' }
}

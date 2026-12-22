import { z } from 'zod'
import isEqual from 'lodash/isEqual'
import { studioId } from '@/api/creative-document'
import { apiClient, APIError } from '@/api/client'
import {
  studioBlob,
  studioConfig,
  studioPart,
  studioValue,
  studioWrite,
  projectPath,
  editHeaders,
} from '@/api/creative'
import {
  isPortableRecipe,
  guidedTool,
  type SkillCard,
  type SkillEdition,
  type SkillRequest,
  type SkillStamp,
  skillSource,
  edition,
  skillShelf,
  skillHistory,
  skillCard,
} from '@/api/creative-recipes'
import { skillQuote, trialCost } from '@/api/creative-shoots'

const root = '/v1/creative/skills'
const editions = (series: string) =>
  root + '/' + studioPart(series) + '/editions'
const toolCheck = z
  .object({
    revision_id: studioId,
    target_id: studioId,
    tool: guidedTool,
    model_id: studioId,
    start: z.number().int().min(0).max(43200),
    end: z.number().int().positive().max(43200),
  })
  .strict()
export type ToolCheck = z.infer<typeof toolCheck>
const estimate = toolCheck.extend({
  provider: z.string(),
  model: z.string(),
  instance: z.string(),
  route: z.enum(['ideas', 'whole', 'first']),
  size: z.tuple([z.number().int().positive(), z.number().int().positive()]),
  seconds: z.number().int().min(0).max(12),
  cost: trialCost.refine((v) => v.calls === 1 && v.basis !== 'local'),
})
async function readEdition(series: string, id: string, signal?: AbortSignal) {
  const result = studioValue(
    skillSource,
    await apiClient.get<unknown>(editions(series) + '/' + studioPart(id), {
      ...studioConfig,
      signal,
    }),
  )
  if (result.selected.id !== id || result.selected.series_id !== series)
    throw new APIError(502, 'INVALID_STUDIO_RESPONSE', 'skill_changed')
  return result
}

export const studioSkills = {
  async transferable(series: string, id: string, signal?: AbortSignal) {
    const { latest, selected } = await readEdition(series, id, signal)
    if (latest.visibility === 'retired')
      throw new APIError(409, 'INVALID_SKILL_REFERENCE', 'transfer_retired')
    if (latest.id !== id)
      throw new APIError(409, 'INVALID_SKILL_REFERENCE', 'skill_changed')
    if (!isPortableRecipe(latest) || !isEqual(selected, latest))
      throw new APIError(409, 'INVALID_SKILL_REFERENCE', 'transfer_invalid')
    return latest
  },
  async inspect(pid: string, input: ToolCheck, signal?: AbortSignal) {
    const request = studioValue(toolCheck, input)
    const result = studioValue(
      estimate,
      await apiClient.post<unknown>(
        projectPath(pid) + '/skill-check',
        request,
        { ...editHeaders(input.revision_id), signal },
      ),
    )
    if (
      Object.keys(request).some(
        (k) => result[k as keyof ToolCheck] !== request[k as keyof ToolCheck],
      ) ||
      result.route !==
        (
          {
            'ideas/1': 'ideas',
            'choreo/1': 'ideas',
            'look/1': 'whole',
            'animate/1': 'first',
          } as const
        )[request.tool]
    )
      throw new APIError(502, 'INVALID_STUDIO_RESPONSE', 'skill_changed')
    return result
  },
  cli() {
    return studioBlob(root + '/cli', ['application/octet-stream'], 128 * 1024)
  },
  async list(before: string | null, signal?: AbortSignal) {
    return studioValue(
      skillShelf,
      await apiClient.get<unknown>(
        root + (before ? '?before=' + studioPart(before) : ''),
        { ...studioConfig, signal },
      ),
    )
  },
  async history(series: string, before: number | null, signal?: AbortSignal) {
    return studioValue(
      skillHistory,
      await apiClient.get<unknown>(
        editions(series) +
          (before ? '?before=' + encodeURIComponent(before) : ''),
        { ...studioConfig, signal },
      ),
    )
  },
  async source(stamp: SkillStamp, signal?: AbortSignal) {
    if (!stamp.series_id)
      throw new APIError(409, 'INVALID_SKILL_REFERENCE', 'skill_changed')
    const result = await readEdition(stamp.series_id, stamp.id, signal)
    const { selected } = result
    if (
      selected.package.recipe.tool !== stamp.tool ||
      selected.package.title !== stamp.title ||
      selected.number !== stamp.number
    )
      throw new APIError(502, 'INVALID_STUDIO_RESPONSE', 'skill_changed')
    return result
  },
  async put(data: SkillEdition, key: string, base?: SkillCard) {
    const input = studioValue(edition, data)
    return studioValue(
      skillCard,
      await apiClient.post<unknown>(
        base ? editions(base.series_id) : root,
        input,
        base ? editHeaders(base.id, key) : studioWrite(key),
      ),
    )
  },
  async retire(card: SkillCard, key: string) {
    return studioValue(
      skillCard,
      await apiClient.post<unknown>(
        root + '/' + studioPart(card.series_id) + '/retire',
        {},
        editHeaders(card.id, key),
      ),
    )
  },
  async quote(pid: string, request: SkillRequest, key: string) {
    const result = studioValue(
      skillQuote,
      await apiClient.post<unknown>(
        projectPath(pid) + '/skill-quotes',
        request,
        { ...editHeaders(request.revision_id, key), timeout: 120000 },
      ),
    )
    const d = result.direction
    if (
      d.skill.source !== request.skill.source ||
      d.skill.value !== request.skill.value ||
      d.revision_id !== request.revision_id ||
      d.target_id !== request.target_id ||
      d.model_id !== request.model_id ||
      d.start !== request.start ||
      d.end !== request.end ||
      d.frame !== request.frame ||
      (d.crop ?? 500) !== (request.crop ?? 500) ||
      d.language !== request.language ||
      d.skill.controls.mirror !== request.skill.controls.mirror ||
      d.skill.controls.reverse !== request.skill.controls.reverse ||
      d.skill.controls.strength !== request.skill.controls.strength
    )
      throw new APIError(502, 'INVALID_STUDIO_RESPONSE', 'skill_changed')
    return result
  },
}

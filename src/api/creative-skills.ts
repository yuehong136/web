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
  type SkillCard,
  type SkillEdition,
  type SkillRequest,
  edition,
  skillShelf,
  skillHistory,
  skillCard,
} from '@/api/creative-recipes'
import { skillQuote } from '@/api/creative-shoots'

const root = '/v1/creative/skills'
const editions = (series: string) =>
  root + '/' + studioPart(series) + '/editions'
export const studioSkills = {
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
      d.language !== request.language ||
      d.skill.controls.mirror !== request.skill.controls.mirror ||
      d.skill.controls.reverse !== request.skill.controls.reverse ||
      d.skill.controls.strength !== request.skill.controls.strength
    )
      throw new APIError(502, 'INVALID_STUDIO_RESPONSE', 'skill_changed')
    return result
  },
}

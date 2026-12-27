import {
  getChunkByRefId,
  groupConsecutiveReferences,
  hasPicture,
  isPictureGroup,
  punctuationAt,
  withoutMarkerSpace,
} from './reference-utils'
import type { ReferenceChunk } from './reference-replacer'

/** Only protocol markers get a custom renderer. An ordinary x<sup>2</sup> stays math. */
function availableCitationTag(content: string) {
  const base = 'inline-citation'
  if (!content.includes('<')) return base
  // XMarkdown dispatches every matching HTML element to the custom renderer.
  // A tag already present in an imported document must stay ordinary content.
  const used = new Set<string>()
  for (const [, name] of content.matchAll(/<\/?(inline-citation(?:-\d+)?)\b/gi))
    used.add(name.toLowerCase())
  let tag = base
  for (let suffix = 1; used.has(tag); suffix++) tag = base + '-' + suffix
  return tag
}

/**
 * Build the source list and the visible answer from exactly the same markers.
 * Each group of pictures sits between two Markdown parts. No model-provided placeholder
 * (including an example in a code block) can split a part.
 */
export function prepareAnswer(content: string, references: ReferenceChunk[]) {
  const groups = groupConsecutiveReferences(content)
  const citationTag = groups.length ? availableCitationTag(content) : null
  const cited = new Set<ReferenceChunk>()
  const parts: string[] = []
  const figures: ReferenceChunk[][] = []
  let markdown = ''
  let cursor = 0
  // Chips with only spaces between them follow the same claim.
  let claimEnd = 0
  let afterChip = false
  for (const group of groups) {
    for (const { id } of group) {
      const chunk = getChunkByRefId(id, references)
      if (chunk) cited.add(chunk)
    }
    const between = content.slice(cursor, group[0].start)
    markdown += between
    cursor = group[group.length - 1].end
    if (!afterChip || /[^ \t]/.test(between)) claimEnd = markdown.length
    // Keep sentence punctuation with the claim, ahead of its chips.
    const punctuation = punctuationAt(content, cursor)
    if (punctuation) {
      markdown =
        withoutMarkerSpace(markdown.slice(0, claimEnd)) +
        punctuation +
        markdown.slice(claimEnd)
      cursor += punctuation.length
    }
    if (isPictureGroup(group, references)) {
      parts.push(markdown)
      markdown = ''
      afterChip = false
      figures.push(
        uniquePictures(group.map(({ id }) => getChunkByRefId(id, references)!)),
      )
      continue
    }
    const ids = group.map(({ id }) => id).join(',')
    markdown += `<${citationTag}>${ids}</${citationTag}>`
    afterChip = !punctuation
  }
  parts.push(markdown + content.slice(cursor))
  return {
    parts,
    figures,
    /** Cited pictures the text does not show itself. */
    furtherFigures: uniquePictures(
      [...cited].filter(hasPicture),
      new Set(figures.flat().map(({ image_id }) => image_id)),
    ).filter(({ image_id }) => !content.includes(image_id!)),
    cited: [...cited],
    citationTag,
  }
}

/** Several passages can share a picture; it is shown once. */
function uniquePictures(
  chunks: ReferenceChunk[],
  shown = new Set<string | undefined>(),
) {
  return chunks.filter(({ image_id }) => {
    if (shown.has(image_id)) return false
    shown.add(image_id)
    return true
  })
}

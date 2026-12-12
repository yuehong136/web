import {
  getChunkByRefId,
  groupConsecutiveReferences,
  shouldShowCarousel,
  type ReferenceGroup,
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
 * Each carousel sits between two Markdown parts. No model-provided placeholder
 * (including an example in a code block) can split a part.
 */
export function prepareAnswer(content: string, references: ReferenceChunk[]) {
  const groups = groupConsecutiveReferences(content)
  const citationTag = groups.length ? availableCitationTag(content) : null
  const cited = new Set<ReferenceChunk>()
  const parts: string[] = []
  const carouselGroups: ReferenceGroup[] = []
  let markdown = ''
  let cursor = 0
  for (const group of groups) {
    for (const { id } of group) {
      const chunk = getChunkByRefId(id, references)
      if (chunk) cited.add(chunk)
    }
    markdown += content.slice(cursor, group[0].start)
    cursor = group[group.length - 1].end
    if (shouldShowCarousel(group, references)) {
      parts.push(markdown)
      markdown = ''
      carouselGroups.push(group)
      continue
    }
    // Keep sentence punctuation with the claim, ahead of the grouped chip.
    while (
      cursor < content.length &&
      /[。．，、；：！？.,;:!?]/.test(content[cursor])
    ) {
      markdown += content[cursor++]
    }
    const ids = group.map(({ id }) => id).join(',')
    markdown += `<${citationTag}>${ids}</${citationTag}>`
  }
  parts.push(markdown + content.slice(cursor))
  return {
    parts,
    carouselGroups,
    cited: [...cited],
    citationTag,
  }
}

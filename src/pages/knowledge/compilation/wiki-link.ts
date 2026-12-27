import type { ArtifactItem } from '@/api/knowledge-compilation'

// A compiled article can contain arbitrary markdown. Only resolve a complete
// local wiki path, never a matching suffix on another host or in another KB.
export function wikiLink(href: string, dataset: string): ArtifactItem | null {
  const match =
    /^(?:\.\/|\/)?(?:artifact\/([^/]+)\/)?(entity|concept)\/([^/?#\s]+)$/u.exec(
      href.trim(),
    )
  if (!match || (match[1] && match[1] !== dataset)) return null
  let slug: string
  try {
    slug = decodeURIComponent(match[3])
  } catch {
    return null
  }
  if (
    slug === '.' ||
    slug === '..' ||
    /[\\/%?#"'<>\s]/u.test(slug) ||
    Array.from(slug).some((char) => char.charCodeAt(0) < 32)
  )
    return null
  return { page_type: match[2], slug, title: slug }
}

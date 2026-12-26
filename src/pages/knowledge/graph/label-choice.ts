/** On screen a label is this high at any scale: a graph is read as a whole. */
export const LABEL_SIZE = 12
/** In characters as wide as they are high; Latin ones take about half. */
const MAX_WIDTH = 12
const GAP = 4

export interface LabelCandidate {
  id: string
  text: string
  x: number
  y: number
  /** Radius of its node. */
  r: number
}

const isWide = (char: string) => char.codePointAt(0)! > 0x2e7f

export const textWidth = (text: string) =>
  [...text].reduce((width, char) => width + (isWide(char) ? 1 : 0.6), 0)

/** Cut by width, so that a Chinese and an English name take the same room. */
export function shorten(text: string, max = MAX_WIDTH): string {
  if (textWidth(text) <= max) return text
  let width = 1
  let end = 0
  for (const char of text) {
    width += isWide(char) ? 1 : 0.6
    if (width > max) break
    end += char.length
  }
  return `${text.slice(0, end).trimEnd()}…`
}

/** These get their label even where another node lies over a part of it. */
const LANDMARKS = 12

/**
 * The labels that fit without covering one another or a node. Earlier
 * candidates go first, so sort them by importance. Zooming in makes room for
 * more.
 */
export function chooseLabels(
  candidates: readonly LabelCandidate[],
  zoom: number,
): Set<string> {
  const chosen = new Set<string>()
  const taken: { left: number; right: number; top: number; bottom: number }[] =
    []
  const nodes = candidates.map(({ x, y, r }) => ({
    left: (x - r) * zoom,
    right: (x + r) * zoom,
    top: (y - r) * zoom,
    bottom: (y + r) * zoom,
  }))
  for (const [at, { id, text, x, y, r }] of candidates.entries()) {
    const half = (textWidth(shorten(text)) * LABEL_SIZE) / 2 + GAP
    const top = (y + r) * zoom
    const box = {
      left: x * zoom - half,
      right: x * zoom + half,
      top,
      bottom: top + LABEL_SIZE + 2 * GAP,
    }
    const meets = (other: typeof box) =>
      box.left < other.right &&
      box.right > other.left &&
      box.top < other.bottom &&
      box.bottom > other.top
    if (taken.some(meets) || (at >= LANDMARKS && nodes.some(meets))) continue
    taken.push(box)
    chosen.add(id)
  }
  return chosen
}

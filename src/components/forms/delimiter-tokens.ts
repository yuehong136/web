const whitespace: Record<string, string> = {
  '\n': '↵',
  '\r': '␍',
  '\t': '⇥',
  ' ': '␣',
  '\f': '␌',
  '\v': '␋',
}

/** Display only. The parser receives the original string, including duplicates. */
export function delimiterTokens(value = '') {
  const tokens = new Set<string>()
  let start = 0
  // Group nonempty pairs. Unmatched backticks stay visible during editing.
  for (const match of value.matchAll(/`([^`]+)`/gu)) {
    for (const point of value.slice(start, match.index)) tokens.add(point)
    tokens.add(match[1])
    start = match.index + match[0].length
  }
  for (const point of value.slice(start)) tokens.add(point)
  return Array.from(tokens, (raw) => ({
    raw,
    display: Array.from(raw, (point) => whitespace[point] ?? point).join(''),
  }))
}

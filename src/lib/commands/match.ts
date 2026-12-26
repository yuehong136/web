const normalize = (value: string) =>
  value.normalize('NFKC').trim().toLocaleLowerCase()

/** Every whitespace-separated term of the query appears in the text. */
export const matchesQuery = (text: string, query: string) => {
  const terms = normalize(query).split(/\s+/).filter(Boolean)
  const haystack = normalize(text)
  return terms.every((term) => haystack.includes(term))
}

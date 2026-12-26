/**
 * A question about a passage of an answer. The passage goes in front of the
 * question as a Markdown quote, in the same message: the service stores and
 * returns it with the question, and the thread takes the two apart again.
 */

/** Longer selections are cut: the model has the whole answer in its history. */
export const QUOTE_LIMIT = 500

export function clipQuote(text: string) {
  const characters = Array.from(text.trim())
  return characters.length > QUOTE_LIMIT
    ? `${characters
        .slice(0, QUOTE_LIMIT - 1)
        .join('')
        .trimEnd()}…`
    : characters.join('')
}

/** A quote says nothing by itself, so an empty question stays empty. */
export function withQuote(quote: string, question: string) {
  if (!quote || !question.trim()) return question
  const quoted = quote
    .split('\n')
    .map((line) => (line.trim() ? `> ${line}` : '>'))
    .join('\n')
  return `${quoted}\n\n${question}`
}

// Only what `withQuote` writes: a pasted ">>> print(1)" is not a quote.
const QUOTED = /^((?:>(?: [^\n]*)?\n)+)\n(?=\s*\S)([\s\S]+)$/

export interface QuotedQuestion {
  quote: string
  question: string
}

export function splitQuote(content: string): QuotedQuestion {
  const match = QUOTED.exec(content)
  const quote = match?.[1].replace(/^> ?/gm, '').trim()
  return match && quote
    ? { quote, question: match[2] }
    : { quote: '', question: content }
}

/**
 * A message taken back into the composer, ahead of what has been written
 * there since. The composer holds one quote: with a different one in it
 * already, the message keeps its own as text.
 */
export function reopenQuestion(
  message: string,
  draft: { quote?: string; text?: string },
): { quote: string; text: string } {
  const { quote, question } = splitQuote(message)
  const text =
    quote && draft.quote && quote !== draft.quote ? message : question
  return {
    quote: draft.quote || quote,
    text: draft.text?.trim() ? `${text}\n\n${draft.text}` : text,
  }
}

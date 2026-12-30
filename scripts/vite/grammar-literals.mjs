// Shiki ships each grammar as JSON in a quoted string. Compile that static
// data once, letting the minifier emit keys and regex strings without a
// second layer of escaping. Keep the wrapper, imports and lazy boundaries.
const declaration = /^const lang = Object\.freeze\(JSON\.parse\((".+")\)\)$/m
// Languages often reuse a long TextMate regexp or scope in many rules.
// Only share immutable string values. Rule objects and arrays keep distinct
// identities for grammar consumers. Local bindings cannot shadow imports.
function poolRules(json) {
  if (json.length < 16_384) return json
  const shapes = new Map()
  const counts = new Map()
  const value = JSON.parse(json, (_, item) => {
    if (typeof item === 'string' && item.length >= 14)
      counts.set(item, (counts.get(item) ?? 0) + 1)
    if (item && typeof item === 'object' && !Array.isArray(item)) {
      const keys = Object.keys(item)
      if (keys.length && keys.length <= 12) {
        const signature = JSON.stringify(keys)
        shapes.set(signature, (shapes.get(signature) ?? 0) + 1)
      }
    }
    return item
  })
  const bindings = new Map()
  const declarations = []
  for (const [text, count] of counts) {
    // Pool medium-sized repeated scopes too. Smaller savings mostly add
    // bindings without reducing the compressed worker chunks.
    if (count < 2 || (count - 1) * (text.length - 6) < 96) continue
    const name = 's' + bindings.size
    bindings.set(text, name)
    declarations.push(name + '=' + JSON.stringify(text))
  }
  // A factory for recurring record shapes shares key names, never an
  // object. Field order is significant. Keep calls small and monomorphic.
  const rules = new Map()
  for (const [signature, count] of shapes) {
    const keys = JSON.parse(signature)
    const savings = keys.reduce((n, k) => n + k.length + 1, -4)
    if (count < 4 || savings * (count - 2) < 64) continue
    const name = 'r' + rules.size
    const args = keys.map((_, i) => 'v' + i)
    const pairs = keys.map((k, i) => JSON.stringify(k) + ':' + args[i])
    rules.set(signature, name)
    declarations.push(
      name + '=(' + args.join(',') + ')=>({' + pairs.join(',') + '})',
    )
  }
  if (!declarations.length) return json
  function emit(item) {
    if (Array.isArray(item)) return '[' + item.map(emit).join(',') + ']'
    if (item && typeof item === 'object') {
      const rule = rules.get(JSON.stringify(Object.keys(item)))
      if (rule)
        return rule + '(' + Object.values(item).map(emit).join(',') + ')'
      return (
        '{' +
        Object.entries(item)
          .map(([key, val]) => JSON.stringify(key) + ':' + emit(val))
          .join(',') +
        '}'
      )
    }
    return bindings.get(item) ?? JSON.stringify(item)
  }
  return (
    '(()=>{const ' + declarations.join(',') + ';return ' + emit(value) + '})()'
  )
}

export function grammarLiterals() {
  return {
    name: 'worker-grammar-literals',
    apply: 'build',
    transform: {
      filter: { id: /\/@shikijs\/langs\/dist\/[^/]+\.mjs$/ },
      handler(code) {
        const match = declaration.exec(code)
        if (!match) return
        let json
        try {
          json = JSON.stringify(JSON.parse(JSON.parse(match[1])))
          // A literal would change the meaning of a __proto__ field.
          if (!json.startsWith('{') || json.includes('"__proto__":')) return
          json = poolRules(json)
        } catch {
          // A different upstream representation can run as published.
          return
        }
        return {
          code: code.replace(
            declaration,
            () => `const lang = Object.freeze(${json})`,
          ),
          map: null,
        }
      },
    },
  }
}

// Shiki ships each grammar as JSON in a quoted string. Compile that static
// data once, letting the minifier emit keys and regex strings without a
// second layer of escaping. Keep the wrapper, imports and lazy boundaries.
const declaration = /^const lang = Object\.freeze\(JSON\.parse\((".+")\)\)$/m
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
        } catch {
          // A different upstream representation can run as published.
          return
        }
        // __proto__ has a different meaning in a JS object literal.
        if (!json.startsWith('{') || json.includes('"__proto__":')) return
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

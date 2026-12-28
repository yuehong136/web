// Tailwind repeats the initial value of every registered custom property for
// browsers without @property: Safari before 16.4 and Firefox before 128. The
// browserslist in package.json starts at those versions, so the block never
// applies, yet every page would download and parse it.
const fallback =
  /@layer properties\s*\{\s*@supports\s*[^{]*-webkit-hyphens[^{]*-moz-orient[^{]*\{[^{}]*\{[^{}]*\}\s*\}\s*\}/g

export const dropPropertyFallback = (css) => css.replace(fallback, '')

export function propertyFallback() {
  return {
    name: 'drop-property-fallback',
    apply: 'build',
    transform: {
      filter: { id: /\.css$/, code: /@layer properties/ },
      handler(source) {
        const code = dropPropertyFallback(source)
        if (code !== source) return { code, map: null }
      },
    },
  }
}

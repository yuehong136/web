// The current CSS targets all support WOFF2. KaTeX's prebuilt stylesheet
// references every font three times. Keep the primary face and its original
// format hint, with exactly the same family, weight, style and glyphs.
const sources =
  /(src:url\((fonts\/KaTeX_[\w-]+)\.woff2\) format\("woff2"\)),url\(\2\.woff\) format\("woff"\),url\(\2\.ttf\) format\("truetype"\)(?=[;}])/g

export function katexFonts() {
  return {
    name: 'katex-woff2',
    apply: 'build',
    enforce: 'pre',
    transform: {
      filter: { id: /\/node_modules\/katex\/dist\/katex\.min\.css$/ },
      handler(source) {
        const code = source.replace(sources, '$1')
        if (code !== source) return { code, map: null }
      },
    },
  }
}

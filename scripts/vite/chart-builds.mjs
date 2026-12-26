import path from 'node:path'
import { build } from 'rolldown'

const SCRIPT = /\.ts\?script$/
const SLIDE_CHARTS = path.resolve(
  import.meta.dirname,
  '../../src/components/knowledge/document-preview/components/slide-charts.ts',
)

/**
 * `import('./module.ts?script')` gives the module and all it imports as the
 * text of one classic script, for a document that has to carry its own code.
 */
export function inlineScripts() {
  return {
    name: 'inline-scripts',
    load: {
      filter: { id: SCRIPT },
      async handler(id) {
        const { output } = await build({
          input: id.replace(/\?script$/, ''),
          platform: 'browser',
          write: false,
          transform: {
            target: 'es2023',
            define: { 'process.env.NODE_ENV': '"production"' },
          },
          output: { format: 'iife', minify: true },
        })
        return {
          code: `export default ${JSON.stringify(output[0].code)}`,
          moduleType: 'js',
          map: null,
        }
      },
    },
  }
}

/** pptx-preview imports all of ECharts, which nothing can shake: every chart
 * registers itself. Give it the charts it can draw, still from its own copy of
 * the library: that is an older version, with other colours and margins. */
export function slideCharts() {
  let preview
  return {
    name: 'slide-charts',
    apply: 'build',
    enforce: 'pre',
    resolveId(source, importer) {
      if (!importer) return
      if (
        source === 'echarts' &&
        importer.endsWith('/pptx-preview/dist/pptx-preview.es.js')
      ) {
        preview = importer
        return SLIDE_CHARTS
      }
      if (
        source.startsWith('echarts/') &&
        path.resolve(importer) === SLIDE_CHARTS
      )
        return this.resolve(source, preview, { skipSelf: true })
    },
  }
}

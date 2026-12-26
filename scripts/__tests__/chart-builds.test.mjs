import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import path from 'node:path'
import test from 'node:test'
import vm from 'node:vm'
import { build } from 'rolldown'
import { inlineScripts, slideCharts } from '../vite/chart-builds.mjs'

const src = path.resolve(import.meta.dirname, '../../src')
const { resolve } = createRequire(import.meta.url)

async function bundle(input, output, plugins) {
  const result = await build({
    input,
    platform: 'browser',
    write: false,
    resolve: { alias: { '@': src } },
    transform: { define: { 'process.env.NODE_ENV': '"production"' } },
    output,
    plugins,
  })
  return result.output[0].code
}

/** Runs a script that leaves `echarts` on the window. */
function load(code) {
  const page = vm.createContext({
    navigator: { userAgent: '' },
    setTimeout,
    clearTimeout,
    performance,
  })
  vm.runInContext('var self = globalThis, window = globalThis', page)
  vm.runInContext(code, page)
  return page.echarts
}

function draw(echarts, option) {
  const size = { width: 560, height: 340 }
  const chart = echarts.init(null, null, {
    renderer: 'svg',
    ssr: true,
    ...size,
  })
  chart.setOption(option)
  const svg = chart.renderToSVGString()
  chart.dispose()
  return svg.replace(/zr\d+/g, 'zr')
}

function assertSamePicture(full, reduced, option, name) {
  const expected = draw(full, option)
  assert.match(expected, /<path/, name)
  assert.equal(draw(reduced, option), expected, name)
}

/** Class names count the charts drawn, so every test starts from zero. */
const wholeECharts = async (from) =>
  load(
    await readFile(
      createRequire(from).resolve('echarts/dist/echarts.min.js'),
      'utf8',
    ),
  )
const rows = [
  { month: 'January', sales: 12, cost: 7.5 },
  { month: '二月', sales: 31, cost: 4 },
  { month: 'March', sales: 18, cost: 22 },
]

test('a report draws every chart type as the whole of ECharts would', async () => {
  const module = path.join(
    src,
    'pages/agent/form/html-report/renderer/report-charts.ts',
  )
  const { load: plugin } = inlineScripts()
  assert.ok(plugin.filter.id.test(`${module}?script`))
  assert.equal(plugin.filter.id.test(module), false)
  const { code } = await plugin.handler(`${module}?script`)
  const script = JSON.parse(code.replace('export default ', ''))
  assert.doesNotMatch(script, /<\/script/i)
  assert.match(script, /Apache License 2\.0/)
  const full = await wholeECharts(import.meta.url)
  const reduced = load(script)

  const options = path.join(module, '../echarts-option.ts')
  const { buildChartOption } = await import(
    'data:text/javascript;base64,' +
      Buffer.from(await bundle(options, { format: 'esm' })).toString('base64')
  )
  const types = await readFile(path.join(module, '../../types.ts'), 'utf8')
  const chartTypes = types
    .match(/export type ChartType =((?:\s*\|?\s*'\w+')+)/)[1]
    .match(/\w+/g)
  assert.ok(chartTypes.length >= 8)
  for (const chartType of chartTypes)
    for (const series of [
      [{ dataKey: 'sales', xKey: 'sales', yKey: 'cost' }],
      [
        { dataKey: 'sales', xKey: 'sales', yKey: 'cost', name: 'Sales' },
        { dataKey: 'cost', xKey: 'cost', yKey: 'sales', color: '#c33' },
      ],
    ])
      assertSamePicture(
        full,
        reduced,
        buildChartOption({
          id: 'chart',
          type: 'chart',
          chartType,
          data: rows,
          series,
          xAxisKey: 'month',
          yAxisLabel: 'EUR',
          nameKey: 'month',
          valueKey: 'sales',
          radarKeys: ['month'],
        }),
        chartType,
      )
})

test('a slide draws every chart pptx-preview reads as the whole of ECharts would', async () => {
  const library = resolve('pptx-preview/dist/pptx-preview.es.js')
  const source = await readFile(library, 'utf8')
  // An update that reads more kinds of charts has to extend slide-charts.ts.
  const kinds = new Set(source.match(/(?<=\{type:")\w+(?=",(?:name|radius):)/g))
  assert.deepEqual([...kinds].sort(), ['bar', 'line', 'pie'])
  const [, namespace] = source.match(/import\*as (\w+) from"echarts"/)
  assert.equal(
    source.split(`${namespace}.init(e,null,{renderer:"svg"})`).length,
    2,
  )

  const full = await wholeECharts(library)
  const reduced = load(
    await bundle(
      library.replaceAll('\\', '/'),
      { format: 'iife', name: 'echarts', minify: true },
      [
        slideCharts(),
        {
          name: 'only-its-charts',
          load: (id) =>
            path.resolve(id) === library ? "export * from 'echarts'" : null,
        },
      ],
    ),
  )

  const category = { type: 'category', data: rows.map(({ month }) => month) }
  const value = { type: 'value' }
  const frame = {
    title: { top: 'top', left: 'center', text: 'Title' },
    tooltip: {},
    legend: { bottom: 'bottom', left: 'center' },
    color: ['#4472c4', '#ed7d31'],
  }
  const series = (extra) =>
    ['sales', 'cost'].map((name) => ({
      name,
      data: rows.map((row) => row[name]),
      ...extra,
    }))
  for (const stack of [undefined, 'Ad'])
    for (const [name, option] of Object.entries({
      column: {
        xAxis: category,
        yAxis: value,
        series: series({ type: 'bar', stack }),
      },
      bar: {
        xAxis: value,
        yAxis: category,
        series: series({ type: 'bar', stack }),
      },
      line: {
        xAxis: category,
        yAxis: value,
        series: series({ type: 'line', stack }),
      },
      area: {
        xAxis: category,
        yAxis: value,
        series: series({ type: 'line', stack, areaStyle: {} }),
      },
    }))
      assertSamePicture(full, reduced, { ...frame, ...option }, name)
  for (const radius of ['80%', ['40%', '80%']])
    assertSamePicture(
      full,
      reduced,
      {
        ...frame,
        series: [
          {
            type: 'pie',
            radius,
            startAngle: 60,
            data: rows.map(({ month, sales }) => ({
              name: month,
              value: sales,
            })),
          },
        ],
      },
      `pie ${radius}`,
    )
})

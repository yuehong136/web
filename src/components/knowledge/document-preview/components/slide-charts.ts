/**
 * What `import * as echarts from 'echarts'` means inside pptx-preview: its
 * slides hold bar, line, area, pie and doughnut charts with a title, a legend
 * and a tooltip, drawn as SVG. For no other use: the build takes ECharts from
 * the copy that comes with pptx-preview (scripts/vite/chart-builds.mjs).
 */
import { BarChart, LineChart, PieChart } from 'echarts/charts'
import {
  GridComponent,
  LegendComponent,
  TitleComponent,
  TooltipComponent,
} from 'echarts/components'
import { use as register } from 'echarts/core'
import { LabelLayout } from 'echarts/features'
import { SVGRenderer } from 'echarts/renderers'

register([
  BarChart,
  LineChart,
  PieChart,
  GridComponent,
  LegendComponent,
  TitleComponent,
  TooltipComponent,
  LabelLayout,
  SVGRenderer,
])

export { init } from 'echarts/core'

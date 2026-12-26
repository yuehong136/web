/**
 * The ECharts that a report carries: the charts, components and features that
 * `echarts-option.ts` asks for, drawn as SVG. A new `chartType` or a new option
 * there may need another one here.
 */
import {
  BarChart,
  FunnelChart,
  LineChart,
  PieChart,
  RadarChart,
  ScatterChart,
} from 'echarts/charts'
import {
  GridComponent,
  LegendComponent,
  TooltipComponent,
} from 'echarts/components'
import { init, use as register } from 'echarts/core'
import { LabelLayout, LegacyGridContainLabel } from 'echarts/features'
import { SVGRenderer } from 'echarts/renderers'

register([
  BarChart,
  FunnelChart,
  LineChart,
  PieChart,
  RadarChart,
  ScatterChart,
  GridComponent,
  LegendComponent,
  TooltipComponent,
  LabelLayout,
  // `containLabel` in the grid option.
  LegacyGridContainLabel,
  SVGRenderer,
])

/*! Apache ECharts, licensed under the Apache License 2.0, https://echarts.apache.org */
Object.assign(window, { echarts: { init } })

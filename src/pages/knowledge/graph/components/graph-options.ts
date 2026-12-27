import type { ComboData, EdgeData, GraphOptions, NodeData } from '@antv/g6'
import type { AppearancePreset } from '@/themes'
import type { ThemeMode } from '@/lib/design-tokens'
import {
  COMBO_LAYOUT_CONFIG,
  DEFAULT_COMBO_LABEL,
  FORCE_LAYOUT_CONFIG,
} from '../constants'
import { LABEL_SIZE, shorten } from '../label-choice'
import { LayoutMode } from '../types'
import type { TypeLook } from './graph-node-colors'
import { getGraphTheme } from './graph-theme'

/** What the labels depend on besides the data. The style callbacks read it on
 * every draw, so a change needs no new options. */
export interface LabelState {
  /** Units of the graph for one pixel on screen. */
  scale: number
  nodes: ReadonlySet<string>
  /** Close enough to read what every relation is called. */
  edges: boolean
}

interface GraphLook {
  theme: ThemeMode
  preset: AppearancePreset
  looks: ReadonlyMap<string, TypeLook>
  labels: Readonly<LabelState>
  layoutMode: LayoutMode
  directed: boolean
  /** How long elements take to appear and to go, in milliseconds. Zero for
   * reduced motion, which goes straight to the arranged graph as well. */
  duration: number
}

/** Closer than this there is nothing more to read. */
const ZOOM_RANGE: [number, number] = [0.01, 4]

const nameOf = (datum: NodeData | EdgeData) => String(datum.data?.label ?? '')

export function buildGraphOptions({
  theme,
  preset,
  looks,
  labels,
  layoutMode,
  directed,
  duration,
}: GraphLook): GraphOptions {
  const colors = getGraphTheme(theme, preset)
  const colorOf = (datum: NodeData) =>
    looks.get(String(datum.data?.entityType ?? ''))?.color ??
    colors.textColorSub
  const labelSize = () => LABEL_SIZE * labels.scale
  const edgeLabel = (datum: EdgeData) => shorten(nameOf(datum))
  const edgeWidth = (datum: EdgeData) =>
    Math.min(Math.max((Number(datum.data?.weight) || 1) * 1.5, 1), 5)
  const layout =
    layoutMode === LayoutMode.COMBO ? COMBO_LAYOUT_CONFIG : FORCE_LAYOUT_CONFIG

  return {
    behaviors: [
      'drag-canvas',
      'zoom-canvas',
      { key: 'pinch', type: 'zoom-canvas', trigger: ['pinch'] },
      'drag-element',
      {
        key: 'hover',
        type: 'hover-activate',
        degree: 1,
        inactiveState: 'hover-inactive',
      },
      ...(layoutMode === LayoutMode.COMBO ? ['collapse-expand' as const] : []),
    ],
    plugins: [
      {
        type: 'grid-line',
        size: 40,
        stroke: colors.borderColor,
        border: false,
      },
    ],
    animation: duration > 0 && { duration },
    layout: { ...layout, animation: duration > 0 },
    zoomRange: ZOOM_RANGE,
    node: {
      style: {
        size: (datum: NodeData) => Number(datum.data?.size),
        // Said here too: what a state sets stays until something sets it again.
        opacity: 1,
        cursor: 'pointer',
        fill: colorOf,
        stroke: (datum: NodeData) => `${colorOf(datum)}44`,
        lineWidth: 2,
        labelText: (datum: NodeData) =>
          labels.nodes.has(datum.id) ? shorten(nameOf(datum)) : '',
        labelFill: colors.textColor,
        labelFontSize: labelSize,
        labelFontWeight: 500,
        labelPlacement: 'bottom',
        labelOffsetY: () => 4 * labels.scale,
        labelStroke: colors.surfaceColor,
        labelLineHeight: () => 16 * labels.scale,
        labelLineWidth: () => 3 * labels.scale,
        labelLineJoin: 'round',
      },
      state: {
        inactive: { opacity: 0.22, labelText: '' },
        'hover-inactive': { opacity: 0.22, labelText: '', halo: false },
        lit: {},
        // G6 dims by these as well, and they stay when a dimmed one is hovered.
        active: {
          opacity: 1,
          fillOpacity: 1,
          strokeOpacity: 1,
          lineWidth: 3,
          labelText: nameOf,
          labelFill: colors.textColor,
          labelFillOpacity: 1,
        },
        selected: {
          lineWidth: 4,
          stroke: colors.accentColor,
          haloStroke: colors.accentColor,
          labelText: nameOf,
          labelFontSize: labelSize,
          labelFontWeight: 700,
        },
      },
    },
    edge: {
      style: {
        opacity: 1,
        cursor: 'pointer',
        stroke: colors.edgeColor,
        lineWidth: edgeWidth,
        endArrow: directed,
        endArrowSize: 6,
        labelText: (datum: EdgeData) => (labels.edges ? edgeLabel(datum) : ''),
        labelFill: colors.textColorSub,
        labelFontSize: () => (LABEL_SIZE - 1) * labels.scale,
        labelBackground: true,
        labelBackgroundFill: colors.surfaceColor,
        labelBackgroundRadius: () => 4 * labels.scale,
        labelPadding: () => [2 * labels.scale, 6 * labels.scale],
      },
      state: {
        inactive: { opacity: 0.12, labelText: '' },
        'hover-inactive': { opacity: 0.12, labelText: '' },
        lit: {
          lineWidth: (datum: EdgeData) => edgeWidth(datum) + 1,
          stroke: colors.edgeActiveColor,
          // From further away the names are longer than the lines.
          labelText: (datum: EdgeData) =>
            labels.scale < 2 ? edgeLabel(datum) : '',
        },
        active: {
          opacity: 1,
          strokeOpacity: 1,
          stroke: colors.edgeActiveColor,
          lineWidth: (datum: EdgeData) => edgeWidth(datum) + 1.5,
          labelOpacity: 1,
          labelText: edgeLabel,
        },
        selected: {
          stroke: colors.accentColor,
          lineWidth: (datum: EdgeData) => edgeWidth(datum) + 2,
          labelText: nameOf,
          labelFontSize: () => (LABEL_SIZE - 1) * labels.scale,
        },
      },
    },
    combo: {
      style: (datum: ComboData) =>
        datum.data?.label === DEFAULT_COMBO_LABEL
          ? { stroke: 'transparent', fill: 'transparent' }
          : {
              stroke: colors.workspaceBorderColor,
              fill: colors.surfaceSubtleColor,
              lineWidth: 1,
              lineDash: [4, 4],
            },
    },
  }
}

/** The editor's row, in CSS pixels. */
export interface Room {
  total: number
  /** From the right end of the row to the edge of the window. The run panel
   * comes in from that edge, so this much of it lies beside the row. */
  gutter: number
  viewport: number
}

export interface OpenPanels {
  form: boolean
  run: boolean
  rail: boolean
}

export interface Columns {
  /** Too narrow for columns: the rail lies under the canvas, panels over it. */
  stacked: boolean
  /** Whether an opened form gets a column of its own. */
  docks: boolean
  /** How wide that column is, and how wide it can be dragged. */
  form: number
  formMax: number
  /** The width of the run panel, open or not; 0 leaves it to the panel. */
  run: number
  /** All that lies to the right of the canvas. */
  side: number
  /** A panel stands where the rail is, or the rail is closed. */
  covered: boolean
}

const CANVAS_MIN = 352
export const FORM_MIN = 320
const RUN_MIN = 384
const RAIL = 320
/** Of the row: what the canvas keeps, and what a form gets, by default. */
const SHARE = 0.36

/** Between the two; where they cross, `min` counts. */
const clamp = (min: number, value: number, max: number) =>
  Math.round(Math.max(min, Math.min(value, max)))

/**
 * Divides the row between the canvas, the node form and the run panel. The
 * canvas always keeps `CANVAS_MIN`. When all three do not fit side by side,
 * the form opens over the run panel, which is still there when it closes.
 */
export function resolveColumns(
  { total, gutter, viewport }: Room,
  open: OpenPanels,
  /** The width the form was dragged to. */
  wanted?: number,
): Columns {
  if (total < CANVAS_MIN + FORM_MIN)
    return {
      stacked: true,
      docks: false,
      form: FORM_MIN,
      formMax: FORM_MIN,
      run: 0,
      side: 0,
      covered: !open.rail,
    }

  const canvas = Math.max(CANVAS_MIN, total * SHARE)
  const usual = clamp(400, total * SHARE, 560)
  const docks = !open.run || total >= CANVAS_MIN + FORM_MIN + RUN_MIN - gutter
  const beside = open.form && docks

  // On the narrowest rows even `RUN_MIN` would take from the canvas.
  const room = gutter + total - CANVAS_MIN
  const run = clamp(
    Math.min(RUN_MIN, room),
    beside ? gutter + total - canvas - usual : room,
    clamp(448, viewport * 0.38, 640),
  )
  const taken = open.run ? run - gutter : 0
  const formMax = Math.max(FORM_MIN, Math.round(total - taken - CANVAS_MIN))
  const form = clamp(
    FORM_MIN,
    wanted ?? Math.min(usual, total - taken - canvas),
    formMax,
  )
  return {
    stacked: false,
    docks,
    form,
    formMax,
    run,
    side: (beside ? form : 0) + taken || (open.rail ? RAIL : 0),
    covered: beside || open.run || !open.rail,
  }
}

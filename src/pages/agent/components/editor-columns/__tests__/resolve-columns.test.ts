import { describe, expect, it } from 'vitest'
import { resolveColumns } from '../resolve-columns'

const GUTTER = 8
const resolve = (
  total: number,
  open: { form?: boolean; run?: boolean; rail?: boolean },
  wanted?: number,
) =>
  resolveColumns(
    { total, gutter: GUTTER, viewport: total + 318 },
    { form: false, run: false, rail: true, ...open },
    wanted,
  )
const widths = Array.from({ length: 170 }, (_, step) => 672 + step * 13)

describe('the columns of the editor', () => {
  it('are stacked where a form does not fit beside the canvas', () => {
    expect(resolve(671, { form: true })).toMatchObject({
      stacked: true,
      docks: false,
      side: 0,
    })
    expect(resolve(672, { form: true })).toMatchObject({
      stacked: false,
      docks: true,
      form: 320,
    })
  })

  it('come back as they were when a panel closes', () => {
    expect(resolve(1100, {})).toMatchObject({ side: 320, covered: false })
    expect(resolve(1100, { form: true }).covered).toBe(true)
  })

  it('leave no room and nothing to reach where the rail is closed', () => {
    for (const total of [600, 1100])
      expect(resolve(total, { rail: false })).toMatchObject({
        side: 0,
        covered: true,
      })
    expect(resolve(600, {}).covered).toBe(false)
  })

  it('leave the canvas a usable width, whatever is open and wanted', () => {
    for (const total of widths)
      for (const form of [true, false])
        for (const run of [true, false])
          for (const wanted of [undefined, 1, 500, 5000]) {
            const columns = resolve(total, { form, run }, wanted)
            const label = JSON.stringify({ total, form, run, wanted, columns })
            expect(total - columns.side, label).toBeGreaterThanOrEqual(352)
            if (!columns.docks) continue
            expect(columns.form, label).toBeGreaterThanOrEqual(320)
            expect(columns.form, label).toBeLessThanOrEqual(columns.formMax)
            // Side by side: no gap between them, and neither covers the other.
            if (form)
              expect(columns.side, label).toBe(
                columns.form + (run ? columns.run - GUTTER : 0),
              )
          }
  })

  it('lay the form over the run panel where three do not fit', () => {
    const both = resolve(962, { form: true, run: true })
    expect(both.docks).toBe(false)
    expect(both.side).toBe(both.run - GUTTER)
    expect(resolve(962, { run: true }).side).toBe(both.side)
    expect(resolve(1122, { form: true, run: true }).docks).toBe(true)
  })

  it('do not move the run panel while the form is made wider', () => {
    const { run } = resolve(1600, { form: true, run: true })
    for (const wanted of [320, 400, 600])
      expect(resolve(1600, { form: true, run: true }, wanted).run).toBe(run)
  })

  it('know the width of the run panel before it opens', () => {
    for (const total of widths)
      expect(resolve(total, { run: true }).run).toBe(resolve(total, {}).run)
  })
})

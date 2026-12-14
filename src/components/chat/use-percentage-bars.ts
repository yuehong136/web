import { useEffect, useRef, type ReactNode } from 'react'
import './percentage-bars.css'

// Model text never becomes CSS. Only complete, consistently formatted
// percentage columns can use the shared 0–100 scale.
function percentage(cell: HTMLTableCellElement) {
  if (cell.querySelector('a, img, button, code, sup, table')) return null
  const match = /^(\d{1,3}(?:\.\d+)?)\s*[%％]$/u.exec(cell.textContent.trim())
  if (!match) return null
  const value = Number(match[1])
  return value <= 100 ? value : null
}

export function usePercentageBars(content: ReactNode, enabled = true) {
  const ref = useRef<HTMLTableElement>(null)
  useEffect(() => {
    const table = ref.current
    if (!enabled || !table || table.tBodies.length !== 1) return
    const body = table.tBodies[0]
    if (body.rows.length < 2 || body.rows.length > 200) return
    const width = body.rows[0].cells.length
    if (width > 24 || width < 2) return
    const rows = Array.from(body.rows)
    if (
      rows.some(
        (row) =>
          row.cells.length !== width ||
          Array.from(row.cells).some(
            (cell) => cell.colSpan !== 1 || cell.rowSpan !== 1,
          ),
      )
    )
      return
    const decorated: HTMLTableCellElement[] = []
    for (let col = 0; col < width; col++) {
      const values = rows.map((row) => percentage(row.cells[col]))
      if (values.includes(null)) continue
      rows.forEach((row, i) => {
        const cell = row.cells[col]
        cell.classList.add('answer-percentage')
        cell.style.setProperty('--answer-share', `${values[i]}%`)
        decorated.push(cell)
      })
    }
    return () => {
      for (const cell of decorated) {
        cell.classList.remove('answer-percentage')
        cell.style.removeProperty('--answer-share')
      }
    }
  }, [content, enabled])
  return ref
}

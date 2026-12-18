export interface Point {
  x: number
  y: number
}

export interface Stroke {
  tool: 'brush' | 'erase'
  diameter: number
  points: Point[]
}

export interface Dimensions {
  width: number
  height: number
}

export function imagePoint(
  event: { clientX: number; clientY: number },
  canvas: HTMLCanvasElement,
): Point {
  // Use the displayed rectangle, even when the browser scales the page or image.
  const rect = canvas.getBoundingClientRect()
  return {
    x: ((event.clientX - rect.left) * canvas.width) / rect.width,
    y: ((event.clientY - rect.top) * canvas.height) / rect.height,
  }
}

function context(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx || ctx.isContextLost?.()) throw new Error('Canvas unavailable')
  return ctx
}

export function drawSegment(
  canvas: HTMLCanvasElement,
  stroke: Stroke,
  index: number,
) {
  const ctx = context(canvas)
  const point = stroke.points[index]
  ctx.globalCompositeOperation =
    stroke.tool === 'erase' ? 'destination-out' : 'source-over'
  ctx.beginPath()
  if (index === 0) {
    // A single click or tap is a valid stroke.
    ctx.arc(point.x, point.y, stroke.diameter / 2, 0, 2 * Math.PI)
    ctx.fill()
  } else {
    const previous = stroke.points[index - 1]
    ctx.lineCap = 'round'
    ctx.lineWidth = stroke.diameter
    ctx.moveTo(previous.x, previous.y)
    ctx.lineTo(point.x, point.y)
    ctx.stroke()
  }
}

export function replay(
  canvas: HTMLCanvasElement,
  initial: HTMLImageElement | null,
  history: (Stroke | 'clear')[],
) {
  const ctx = context(canvas)
  const { width, height } = canvas
  const reset = history.lastIndexOf('clear')
  ctx.clearRect(0, 0, width, height)
  ctx.fillStyle = ctx.strokeStyle = getComputedStyle(canvas).color
  if (initial && reset < 0) {
    // An uploaded mask has the inverse alpha of the visible selection.
    ctx.globalCompositeOperation = 'source-over'
    ctx.fillRect(0, 0, width, height)
    ctx.globalCompositeOperation = 'destination-out'
    ctx.drawImage(initial, 0, 0)
  }
  for (const stroke of history.slice(reset + 1)) {
    if (stroke === 'clear') continue
    stroke.points.forEach((_, i) => drawSegment(canvas, stroke, i))
  }
}

// Only the alpha channel crosses the API boundary. Keep the edge binary so a
// single selected pixel is transparent even when the brush was antialiased.
export function encodeAlpha(pixels: Uint8ClampedArray) {
  let selected = false
  for (let i = 0; i < pixels.length; i += 4) {
    const inside = pixels[i + 3] >= 128
    pixels[i] = pixels[i + 1] = pixels[i + 2] = 0
    pixels[i + 3] = inside ? 0 : 255
    if (inside) selected = true
  }
  return selected
}

export async function exportMask(canvas: HTMLCanvasElement) {
  const source = context(canvas)
  const output = document.createElement('canvas')
  output.width = canvas.width
  output.height = canvas.height
  try {
    const target = context(output)
    let selected = false
    // Read in strips. Never keep a full-resolution copy for each undo step.
    for (let top = 0; top < canvas.height; top += 128) {
      const height = Math.min(canvas.height - top, 128)
      const strip = source.getImageData(0, top, canvas.width, height)
      if (encodeAlpha(strip.data)) selected = true
      target.putImageData(strip, 0, top)
    }
    if (!selected) return 'empty'
    const blob = await new Promise<Blob | null>((resolve) =>
      output.toBlob(resolve, 'image/png'),
    )
    if (!blob?.size || blob.type !== 'image/png')
      throw new Error('Invalid mask')
    if (blob.size >= 4_000_000) return 'tooLarge'
    return new File([blob], 'mask.png', { type: blob.type })
  } finally {
    output.width = output.height = 0
  }
}

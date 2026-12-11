#!/usr/bin/env node
/**
 * Renders SVG files in Chrome and writes each one as a WebP beside it.
 *
 * For illustrations that are a bitmap in an SVG frame (a screenshot or photo
 * exported from a design tool): the SVG carries the bitmap at full size as
 * base64, megabytes for a picture shown a few hundred pixels wide. Chrome
 * draws the frame, mask and bitmap exactly as the page would, at `--scale`
 * times the SVG's own size, and encodes the result. Pure vector artwork should
 * stay SVG.
 *
 * Pick the scale from the largest box the picture is shown in: about twice
 * that width in device pixels keeps text sharp on a 2x display. A scale close
 * to the display size blurs, because the picture is then resampled twice by
 * nearly the same factor.
 *
 *   node scripts/browser/rasterize-svg.mjs <file.svg | directory>... \
 *     [--scale 4] [--quality 0.86]
 *
 * The sources are left in place; delete them once the WebP files are wired up.
 * Uses the installed Chrome when BROWSER_CHANNEL=chrome, like the other
 * browser scripts.
 */
import { readFile, readdir, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { parseArgs } from 'node:util'

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    scale: { type: 'string', default: '4' },
    quality: { type: 'string', default: '0.86' },
  },
})
const scale = Number(values.scale)
const quality = Number(values.quality)
if (
  positionals.length === 0 ||
  !(scale > 0) ||
  !(quality > 0 && quality <= 1)
) {
  console.error(
    'usage: rasterize-svg.mjs <file.svg | directory>... [--scale 4] [--quality 0.86]',
  )
  process.exit(2)
}

const files = []
for (const input of positionals) {
  const target = path.resolve(input)
  if ((await stat(target)).isDirectory()) {
    for (const name of (await readdir(target)).sort())
      if (name.endsWith('.svg')) files.push(path.join(target, name))
  } else {
    files.push(target)
  }
}

const { chromium } = await import('playwright')
const browser = await chromium.launch({
  channel:
    process.env.BROWSER_CHANNEL ||
    (process.platform === 'darwin' ? 'chrome' : undefined),
  headless: true,
})
try {
  const page = await browser.newPage()
  // One origin for the page and the pictures keeps the canvas readable.
  const origin = 'https://rasterize.invalid'
  await page.route(`${origin}/**`, async (route) => {
    const index = Number(new URL(route.request().url()).pathname.slice(1))
    if (Number.isNaN(index) || !files[index])
      return route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html>',
      })
    return route.fulfill({
      contentType: 'image/svg+xml',
      body: await readFile(files[index]),
    })
  })
  await page.goto(`${origin}/page`)

  let before = 0
  let after = 0
  for (const [index, file] of files.entries()) {
    const result = await page.evaluate(
      async ({ index, scale, quality }) => {
        const image = new Image()
        image.src = `/${index}`
        await image.decode()
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(image.naturalWidth * scale)
        canvas.height = Math.round(image.naturalHeight * scale)
        const context = canvas.getContext('2d')
        context.imageSmoothingQuality = 'high'
        context.drawImage(image, 0, 0, canvas.width, canvas.height)
        const blob = await new Promise((resolve) =>
          canvas.toBlob(resolve, 'image/webp', quality),
        )
        const bytes = new Uint8Array(await blob.arrayBuffer())
        let binary = ''
        for (let offset = 0; offset < bytes.length; offset += 0x8000)
          binary += String.fromCharCode(
            ...bytes.subarray(offset, offset + 0x8000),
          )
        return {
          width: canvas.width,
          height: canvas.height,
          base64: btoa(binary),
        }
      },
      { index, scale, quality },
    )
    const output = file.replace(/\.svg$/, '.webp')
    const bytes = Buffer.from(result.base64, 'base64')
    await writeFile(output, bytes)
    const sourceSize = (await stat(file)).size
    before += sourceSize
    after += bytes.length
    console.log(
      `${path.relative(process.cwd(), output)}  ${result.width}x${result.height}  ${(sourceSize / 1024).toFixed(0)} KB -> ${(bytes.length / 1024).toFixed(1)} KB`,
    )
  }
  console.log(
    `${files.length} files: ${(before / 1024 / 1024).toFixed(2)} MB -> ${(after / 1024 / 1024).toFixed(2)} MB`,
  )
} finally {
  await browser.close()
}

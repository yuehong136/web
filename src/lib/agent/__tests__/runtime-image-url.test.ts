import assert from 'node:assert/strict'
import test from 'node:test'
import { getRuntimeImageFileId } from '../runtime-image-url'

const FILE = '0123456789abcdef0123456789abcdef'

test('getRuntimeImageFileId reads the file ID only from an exact runtime image link on the configured API origin', () => {
  for (const url of [
    `/api/v1/documents/runtime/${FILE}/image`,
    `http://localhost:8000/api/v1/documents/runtime/${FILE}/image`,
  ]) {
    assert.equal(getRuntimeImageFileId(url), FILE, url)
  }

  for (const url of [
    undefined,
    '',
    `/api/v1/documents/runtime/${FILE}/download`,
    `/api/v1/documents/runtime/${FILE}/image/extra`,
    `/api/v1/documents/runtime/${FILE.toUpperCase()}/image`,
    `/api/v1/documents/runtime/${FILE.slice(1)}/image`,
    `/api/v1/documents/runtime/${FILE}/image?run_id=run-1`,
    `/api/v1/documents/runtime/${FILE}/image#top`,
    `/api/v1/documents/artifact/${FILE}.png`,
    ` /api/v1/documents/runtime/${FILE}/image`,
    `//localhost:8000/api/v1/documents/runtime/${FILE}/image`,
    `https://outside.example/api/v1/documents/runtime/${FILE}/image`,
    `http://other@localhost:8000/api/v1/documents/runtime/${FILE}/image`,
    `javascript:/api/v1/documents/runtime/${FILE}/image`,
  ]) {
    assert.equal(getRuntimeImageFileId(url), null, String(url))
  }
})

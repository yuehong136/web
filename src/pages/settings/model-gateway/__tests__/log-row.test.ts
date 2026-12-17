import type { TFunction } from 'i18next'
import { expect, it } from 'vitest'
import type { GatewayLog } from '@/api/model-gateway'
import { rowTime } from '../components/logs/log-row'
import { endpointLabel, endpointPath, shortId } from '../utils'

const at = (day: number, hour: number) => new Date(2026, 10, day, hour, 5, 9)

it("shows only the time of day for today's calls", () => {
  expect(rowTime(at(24, 8).toISOString(), at(24, 20))).toMatch(/^08:05:09$/)
})

it('leads with the date for calls of an earlier day', () => {
  const text = rowTime(at(23, 8).toISOString(), at(24, 7))
  expect(text).toContain('23')
  expect(text).toContain('08:05:09')
  expect(text).not.toBe('08:05:09')
})

it('shows a dash without a start time', () => {
  expect(rowTime(null)).toBe('-')
})

it('tells apart two sessions whose ids begin with the same minute', () => {
  // Two Codex sessions of one acceptance run, 23 seconds apart.
  const first = shortId('01a23b18-5693-7b82-8d11-228da2a3a2c3')
  const second = shortId('01a23b18-b344-7890-8ad6-5571c296031e')
  expect([first, second]).toEqual(['…a2a3a2c3', '…c296031e'])
  expect(shortId('short')).toBe('short')
})

it('names the image endpoint of a logged call by its route and label', () => {
  const t = ((key: string) => key) as unknown as TFunction
  const call = { endpoint: 'images.generations', stream: false } as GatewayLog
  expect(endpointPath(call.endpoint)).toBe('POST /v1/images/generations')
  expect(endpointLabel(t, call)).toMatch(/endpoints\.images$/)
})

it('names video generation and links it to the job submission endpoint', () => {
  const t = ((key: string) => key) as unknown as TFunction
  const call = { endpoint: 'videos', stream: false } as GatewayLog
  expect(endpointPath(call.endpoint)).toBe('POST /v1/videos')
  expect(endpointLabel(t, call)).toMatch(/endpoints\.videos$/)
})

it('names an image edit apart from an image generation', () => {
  const t = ((key: string) => key) as unknown as TFunction
  const call = { endpoint: 'images.edits', stream: true } as GatewayLog
  expect(endpointPath(call.endpoint)).toBe('POST /v1/images/edits')
  expect(endpointLabel(t, call)).toMatch(
    /endpoints\.imageEdits · .*endpoints\.stream$/,
  )
})

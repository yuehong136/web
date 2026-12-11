import { describe, expect, it } from 'vitest'
import { HEADER_ART_OPTIONS } from '../../designer/field-editors/field-options'
import { getCachedHeaderArt, headerArtSlug, loadHeaderArt } from '../header-art'

describe('report header artwork', () => {
  it('falls back to the default image when the report names none', () => {
    expect(headerArtSlug(undefined)).toBe('campus')
    expect(headerArtSlug('')).toBe('campus')
  })

  it("shows no image for 'none' or a name without a file", () => {
    expect(headerArtSlug('none')).toBeUndefined()
    expect(headerArtSlug('no-such-artwork')).toBeUndefined()
  })

  it('has an image file for every choice the designer offers', () => {
    const offered = HEADER_ART_OPTIONS.map((option) => option.value).filter(
      (value) => value !== 'none',
    )
    expect(offered.length).toBeGreaterThan(0)
    for (const value of offered) expect(headerArtSlug(value)).toBe(value)
  })

  it('loads an image as an inlinable JPEG and keeps it for the next report', async () => {
    expect(getCachedHeaderArt('medical')).toBeUndefined()
    const art = await loadHeaderArt('medical')
    expect(art).toMatch(/^data:image\/jpeg;base64,\/9j\//)
    expect(getCachedHeaderArt('medical')).toBe(art)
    await expect(loadHeaderArt('medical')).resolves.toBe(art)
  })

  it('resolves to no image for a name without a file', async () => {
    await expect(loadHeaderArt('no-such-artwork')).resolves.toBeUndefined()
  })
})

import { describe, expect, it } from 'vitest'
import { blendLinear, closestSpectralWavelength, rgbToHex, wavelengthToRgb } from './color'

describe('wavelength to RGB', () => {
  it('paints deep red, green, and blue in the expected channels', () => {
    const red = wavelengthToRgb(650)
    expect(red).toEqual({ r: 255, g: 0, b: 0 })
    expect(rgbToHex(red)).toBe('#ff0000')

    const green = wavelengthToRgb(530)
    expect(green.g).toBeGreaterThan(green.r)
    expect(green.g).toBeGreaterThan(green.b)

    const blue = wavelengthToRgb(450)
    expect(blue.b).toBeGreaterThan(blue.r)
    expect(blue.b).toBeGreaterThan(blue.g)
  })

  it('dims the violet edge instead of leaving it at full brightness', () => {
    const edge = wavelengthToRgb(380)
    const mid = wavelengthToRgb(450)
    const edgeEnergy = edge.r + edge.g + edge.b
    const midEnergy = mid.r + mid.g + mid.b
    expect(edgeEnergy).toBeLessThan(midEnergy)
    expect(edge.b).toBeGreaterThan(edge.g)
  })

  it('finds its way back from a spectral color, and refuses white', () => {
    const green = closestSpectralWavelength(wavelengthToRgb(530))
    expect(green.faithful).toBe(true)
    expect(Math.abs(green.nm - 530)).toBeLessThan(8)

    const orange = closestSpectralWavelength(wavelengthToRgb(600))
    expect(orange.faithful).toBe(true)
    expect(Math.abs(orange.nm - 600)).toBeLessThan(12)

    const white = closestSpectralWavelength({ r: 255, g: 255, b: 255 })
    expect(white.faithful).toBe(false)
    expect(white.distance).toBeGreaterThan(36)
  })

  it('averages two copies of a color back to itself', () => {
    const color = wavelengthToRgb(490)
    const mixed = blendLinear([color, color, color])
    expect(mixed.r).toBeCloseTo(color.r, 0)
    expect(mixed.g).toBeCloseTo(color.g, 0)
    expect(mixed.b).toBeCloseTo(color.b, 0)
  })
})

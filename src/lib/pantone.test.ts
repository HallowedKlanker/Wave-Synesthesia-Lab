import { describe, expect, it } from 'vitest'
import { blendLinear, wavelengthToRgb } from './color'
import { deltaE00, rgbToLab } from './deltae'
import { noteToFrequency } from './notes'
import { nearestPantone, PANTONE_COATED } from './pantone'
import { soundToLight } from './spectrum'

describe('CIEDE2000 and Pantone matching', () => {
  it('is zero for an identical Lab color and matches the Sharma pair', () => {
    const lab = { L: 50, a: 2.6772, b: -79.7751 }
    expect(deltaE00(lab, lab)).toBeCloseTo(0, 8)
    const other = { L: 50, a: 0, b: -82.7485 }
    expect(deltaE00(lab, other)).toBeCloseTo(2.0425, 3)
  })

  it('returns the coated swatch itself when given that swatch', () => {
    const swatch = PANTONE_COATED[0]
    const match = nearestPantone(swatch)
    expect(match.code).toBe(swatch.code)
    expect(match.deltaE).toBeLessThan(0.05)
    expect(PANTONE_COATED.length).toBeGreaterThan(900)
  })

  it('blends two note colors in linear light', () => {
    const c4 = wavelengthToRgb(soundToLight(noteToFrequency('C4')).wavelengthNm)
    const g4 = wavelengthToRgb(soundToLight(noteToFrequency('G4')).wavelengthNm)
    const mixed = blendLinear([c4, g4])
    const again = blendLinear([g4, c4])
    expect(mixed).toEqual(again)
    expect(rgbToLab(mixed).L).toBeGreaterThan(0)
    expect(mixed).not.toEqual(c4)
    const pantone = nearestPantone(mixed)
    expect(pantone.code.endsWith('C')).toBe(true)
    expect(pantone.deltaE).toBeGreaterThan(0)
    expect(pantone.deltaE).toBeLessThan(40)
  })
})

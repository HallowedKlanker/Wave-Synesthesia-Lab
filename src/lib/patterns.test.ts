import { describe, expect, it } from 'vitest'
import { describeAnyWave, schumannModel, shiftToAudible, SPECTRUM_PRESETS } from './bands'
import { driveFromOctaves } from './fractalDrive'
import { colorToTone } from './imageTone'
import { chaosMove, fibonacciRatios, fibonacciSequence, isPrime, sacksCoord, ulamCoord } from './spirals'
import { GOLDEN } from './spirals'
import { applyTimbre, brightnessRatio, estimateFormants, harmonicRichness, rgbToHue, spectralCentroid } from './timbre'
import { pitchColor } from './colorAggregate'

describe('spirals and the chaos game', () => {
  it('places 1 at the origin and 9 at the Ulam corner', () => {
    expect(ulamCoord(1)).toEqual({ x: 0, y: 0 })
    expect(ulamCoord(2)).toEqual({ x: 1, y: 0 })
    expect(ulamCoord(9)).toEqual({ x: 1, y: -1 })
    expect(isPrime(17)).toBe(true)
    expect(isPrime(1)).toBe(false)
  })

  it('puts perfect squares on the Sacks axis', () => {
    const four = sacksCoord(4)
    const nine = sacksCoord(9)
    expect(four.x).toBeCloseTo(2, 5)
    expect(four.y).toBeCloseTo(0, 5)
    expect(nine.x).toBeCloseTo(3, 5)
    expect(nine.y).toBeCloseTo(0, 5)
  })

  it('walks Fibonacci ratios toward phi and steps halfway in the chaos game', () => {
    expect(fibonacciSequence(6)).toEqual([1, 1, 2, 3, 5, 8])
    const ratios = fibonacciRatios(8)
    expect(Math.abs(ratios[ratios.length - 1].centsFromPhi)).toBeLessThan(Math.abs(ratios[2].centsFromPhi))
    expect(ratios[ratios.length - 1].ratio).toBeCloseTo(GOLDEN, 2)
    expect(chaosMove(0, 0, 2, 0, 0.5)).toEqual({ x: 1, y: 0 })
  })
})

describe('Schumann model and the electromagnetic ruler', () => {
  it('lifts every Schumann mode into the audible octave without claiming a measurement', () => {
    const rows = schumannModel(1000)
    expect(rows).toHaveLength(5)
    for (const row of rows) {
      expect(row.audibleHz).toBeGreaterThanOrEqual(110)
      expect(row.audibleHz).toBeLessThanOrEqual(220)
      expect(row.audibleOctaves).toBeGreaterThan(0)
      expect(row.amplitude).toBeGreaterThan(0)
      expect(row.amplitude).toBeLessThanOrEqual(1)
    }
    expect(shiftToAudible(7.83).targetHz).toBeCloseTo(7.83 * 16, 2)
  })

  it('folds Wi-Fi and a gamma ray onto one visible hue by octaves', () => {
    const wifi = describeAnyWave(SPECTRUM_PRESETS.find((item) => item.name === 'Wi-Fi 2.4 GHz')!.hz)
    const gamma = describeAnyWave(3e20)
    expect(wifi.light.wavelengthNm).toBeGreaterThan(380)
    expect(wifi.light.wavelengthNm).toBeLessThan(750)
    expect(wifi.light.octaves).not.toBe(0)
    expect(gamma.light.octaves).toBeLessThan(0)
    expect(gamma.audible.targetHz).toBeGreaterThan(20)
  })
})

describe('image color to tone', () => {
  it('maps a spectral red and refuses to pitch a gray', () => {
    const red = colorToTone({ r: 220, g: 20, b: 20 }, false)
    expect(red.faint).toBe(false)
    expect(red.frequency).toBeGreaterThan(200)
    expect(red.wavelengthNm).toBeGreaterThan(600)
    const gray = colorToTone({ r: 140, g: 140, b: 140 }, false)
    expect(gray.faint).toBe(true)
    expect(gray.frequency).toBeNull()
    expect(gray.volume).toBeLessThan(0.1)
  })

  it('quantizes onto the C major scale', () => {
    const free = colorToTone({ r: 180, g: 40, b: 200 }, false)
    const snapped = colorToTone({ r: 180, g: 40, b: 200 }, true, 0)
    expect(free.frequency).not.toBeNull()
    expect(snapped.frequency).not.toBeNull()
    const midi = Math.round(69 + 12 * Math.log2(snapped.frequency! / 440))
    expect([0, 2, 4, 5, 7, 9, 11].includes(((midi % 12) + 12) % 12)).toBe(true)
  })
})

describe('timbre and fractal depth', () => {
  it('finds the centroid, a brighter spectrum, and formant peaks', () => {
    const mags = Array.from({ length: 64 }, () => 0)
    mags[10] = 4
    expect(spectralCentroid(mags, 20)).toBeCloseTo(200, 5)
    const dark = Array.from({ length: 32 }, () => 0)
    const bright = Array.from({ length: 32 }, () => 0)
    dark[2] = 5
    bright[20] = 5
    expect(brightnessRatio(bright, 100, 1500)).toBeGreaterThan(brightnessRatio(dark, 100, 1500))
    const formant = Array.from({ length: 200 }, () => 0)
    formant[25] = 3
    formant[75] = 4
    formant[140] = 2
    const peaks = estimateFormants(formant, 20)
    expect(peaks[0]).toBeCloseTo(500, 0)
    expect(peaks[1]).toBeCloseTo(1500, 0)
    const pure = Array.from({ length: 80 }, () => 0)
    pure[10] = 5
    const stack = Array.from({ length: 80 }, () => 0)
    stack[10] = 5
    stack[20] = 4
    stack[30] = 3
    expect(harmonicRichness(stack, 22, 220)).toBeGreaterThan(harmonicRichness(pure, 22, 220))
  })

  it('lets brightness lift the color and richness saturate it, without changing hue', () => {
    const base = pitchColor(440)
    const dull = applyTimbre(base, 0.1, 0.05)
    const vivid = applyTimbre(base, 0.9, 0.95)
    expect(Math.abs(rgbToHue(dull) - rgbToHue(base))).toBeLessThan(0.03)
    expect(rgbToHue(vivid)).toBeCloseTo(rgbToHue(base), 2)
    const dullHslLight = (dull.r + dull.g + dull.b) / 3
    const vividHslLight = (vivid.r + vivid.g + vivid.b) / 3
    expect(vividHslLight).toBeGreaterThan(dullHslLight)
  })

  it('deepens the fractal as the octave count goes from 40 to 41', () => {
    const low = driveFromOctaves(40)
    const high = driveFromOctaves(41)
    expect(low.power).toBeCloseTo(2, 5)
    expect(high.iterations).toBeGreaterThan(low.iterations)
    expect(high.power).toBeGreaterThan(low.power)
    expect(high.zoom).toBeLessThan(low.zoom)
  })
})

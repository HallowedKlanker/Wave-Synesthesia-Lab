import { describe, expect, it } from 'vitest'
import { hzToNm, nmToHz, VISIBLE_HZ_MAX, VISIBLE_HZ_MIN, VISIBLE_NM_MAX, VISIBLE_NM_MIN } from './constants'
import { frequencyToNearestNote, noteToFrequency } from './notes'
import { lightToSound, shiftIntoBand, soundToLight } from './spectrum'

describe('wavelength and the speed of light', () => {
  it('inverts nanometres and hertz', () => {
    expect(hzToNm(nmToHz(550))).toBeCloseTo(550, 8)
    expect(nmToHz(hzToNm(440))).toBeCloseTo(440, 6)
  })

  it('puts 750 nm at the red edge and 380 nm at the violet edge', () => {
    expect(VISIBLE_HZ_MIN).toBeCloseTo(nmToHz(VISIBLE_NM_MAX), 6)
    expect(VISIBLE_HZ_MAX).toBeGreaterThan(VISIBLE_HZ_MIN)
    expect(Math.log2(VISIBLE_HZ_MAX / VISIBLE_HZ_MIN)).toBeGreaterThan(0.97)
    expect(Math.log2(VISIBLE_HZ_MAX / VISIBLE_HZ_MIN)).toBeLessThan(1)
  })
})

describe('sound to light', () => {
  it('lifts A4 by exactly 40 octaves into orange-red light', () => {
    const light = soundToLight(440)
    expect(light.octaves).toBe(40)
    expect(light.clamped).toBe(false)
    expect(light.targetHz).toBeCloseTo(440 * 2 ** 40, 0)
    expect(light.wavelengthNm).toBeCloseTo(hzToNm(440 * 2 ** 40), 6)
    expect(light.wavelengthNm).toBeGreaterThan(610)
    expect(light.wavelengthNm).toBeLessThan(630)
    expect(light.targetHz).toBeGreaterThanOrEqual(VISIBLE_HZ_MIN)
    expect(light.targetHz).toBeLessThanOrEqual(VISIBLE_HZ_MAX)
  })

  it('maps every equal-tempered pitch class into the visible window', () => {
    const names = ['C4', 'C#4', 'D4', 'D#4', 'E4', 'F4', 'F#4', 'G4', 'G#4', 'A4', 'A#4', 'B4']
    for (const name of names) {
      const light = soundToLight(noteToFrequency(name))
      expect(light.clamped).toBe(false)
      expect(light.wavelengthNm).toBeGreaterThanOrEqual(VISIBLE_NM_MIN)
      expect(light.wavelengthNm).toBeLessThanOrEqual(VISIBLE_NM_MAX)
      expect(light.targetHz / noteToFrequency(name)).toBeCloseTo(2 ** light.octaves, 6)
    }
  })

  it('gives octave-equivalent notes the same color', () => {
    const a3 = soundToLight(noteToFrequency('A3'))
    const a4 = soundToLight(noteToFrequency('A4'))
    const a5 = soundToLight(noteToFrequency('A5'))
    expect(a3.targetHz).toBeCloseTo(a4.targetHz, 4)
    expect(a5.targetHz).toBeCloseTo(a4.targetHz, 4)
    expect(a3.octaves).toBe(a4.octaves + 1)
    expect(a5.octaves).toBe(a4.octaves - 1)

    const fSharp4 = soundToLight(noteToFrequency('F#4'))
    const fSharp5 = soundToLight(noteToFrequency('F#5'))
    expect(fSharp5.wavelengthNm).toBeCloseTo(fSharp4.wavelengthNm, 4)
    expect(fSharp4.wavelengthNm).toBeGreaterThan(720)
  })

  it('pins a tone in the crack between F and F# to a spectral edge', () => {
    const gapHz = 361.154451575
    const light = soundToLight(gapHz)
    expect(light.clamped).toBe(true)
    expect(light.wavelengthNm).toBeGreaterThanOrEqual(VISIBLE_NM_MIN - 0.01)
    expect(light.wavelengthNm).toBeLessThanOrEqual(VISIBLE_NM_MAX + 0.01)
    const edge = light.targetHz === VISIBLE_HZ_MIN || light.targetHz === VISIBLE_HZ_MAX
    expect(edge).toBe(true)
  })

  it('rejects non-positive frequencies', () => {
    expect(() => soundToLight(0)).toThrow()
    expect(() => soundToLight(-12)).toThrow()
    expect(() => shiftIntoBand(10, 100, 50)).toThrow()
  })
})

describe('light to sound', () => {
  it('folds A4 light back to A4 in octave 4', () => {
    const light = soundToLight(440)
    const back = lightToSound(light.targetHz, 4)
    expect(back.clamped).toBe(false)
    expect(back.targetHz).toBeCloseTo(440, 4)
    expect(back.octaves).toBe(-light.octaves)
  })

  it('preserves pitch class and lands in the requested octave', () => {
    for (const name of ['C4', 'C#4', 'F#5', 'Bb3', 'E2']) {
      const original = noteToFrequency(name)
      const light = soundToLight(original)
      const back = lightToSound(light.targetHz, 4)
      const nearest = frequencyToNearestNote(back.targetHz)
      const parsed = frequencyToNearestNote(original)
      expect(nearest.pc).toBe(parsed.pc)
      expect(Math.abs(nearest.cents)).toBeLessThan(0.05)
      expect(nearest.octave).toBe(4)
    }
    const a3 = lightToSound(soundToLight(noteToFrequency('A4')).targetHz, 3)
    expect(a3.targetHz).toBeCloseTo(220, 4)
  })

  it('hears 650 nm, a spectral red, as G#4 a little sharp', () => {
    const redHz = nmToHz(650)
    const tone = lightToSound(redHz, 4)
    const nearest = frequencyToNearestNote(tone.targetHz)
    expect(nearest.sharpLabel).toBe('G#4')
    expect(nearest.flatLabel).toBe('Ab4')
    expect(nearest.cents).toBeGreaterThan(10)
    expect(nearest.cents).toBeLessThan(25)
    expect(tone.octaves).toBeLessThan(0)
  })
})

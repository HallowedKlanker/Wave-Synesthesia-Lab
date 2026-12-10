import { describe, expect, it } from 'vitest'
import { chladniValue } from './chladni'
import { chordConsonance, closestHarmonicBeat, consonanceWord, describeInterval, modeNumbers } from './consonance'

describe('intervals and consonance', () => {
  it('names a just fifth and an exact octave', () => {
    const fifth = describeInterval(440, 660)
    expect(fifth.name).toBe('perfect fifth')
    expect(fifth.numerator).toBe(3)
    expect(fifth.denominator).toBe(2)
    expect(fifth.errorCents).toBeCloseTo(0, 6)
    expect(fifth.differenceHz).toBeCloseTo(220, 6)
    expect(fifth.coincidence.beatHz).toBeCloseTo(0, 4)
    expect(fifth.coincidence.harmonicLow).toBe(3)
    expect(fifth.coincidence.harmonicHigh).toBe(2)
    expect(consonanceWord(fifth.consonance)).toBe('consonant')

    const octave = describeInterval(440, 880)
    expect(octave.name).toBe('octave')
    expect(octave.numerator).toBe(2)
    expect(octave.denominator).toBe(1)
    expect(octave.coincidence.beatHz).toBeCloseTo(0, 4)
  })

  it('hears the equal-tempered fifth as a just fifth about two cents flat', () => {
    const fifth = describeInterval(440, 440 * 2 ** (7 / 12))
    expect(fifth.baseName).toBe('perfect fifth')
    expect(fifth.errorCents).toBeCloseTo(-1.955, 2)
    expect(fifth.errorCents).toBeLessThan(0)
  })

  it('ranks a fifth as more consonant than a major second', () => {
    const fifth = describeInterval(440, 660).consonance
    const second = describeInterval(440, 440 * 2 ** (2 / 12)).consonance
    expect(fifth).toBeGreaterThan(second)
    expect(chordConsonance([440, 660, 880])).toBeGreaterThan(chordConsonance([440, 466, 494]))
    expect(chordConsonance([440])).toBe(1)
  })

  it('derives Chladni mode numbers from the ratio', () => {
    expect(modeNumbers(660, 440)).toEqual({ n: 3, m: 2 })
    expect(chladniValue(0, 0, 3, 2)).toBeCloseTo(0, 10)
    expect(closestHarmonicBeat(440, 660).beatHz).toBeCloseTo(0, 6)
  })
})

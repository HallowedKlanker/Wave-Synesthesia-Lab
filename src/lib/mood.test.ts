import { describe, expect, it } from 'vitest'
import { inferMode, meanDissonance, scoreMood } from './mood'
import { noteToFrequency } from './notes'

describe('mood scoring', () => {
  it('hears a C major collection as major and an A minor collection as minor', () => {
    const major = [0, 2, 4, 5, 7, 9, 11].reduce((hist, pc) => {
      hist[pc] = 1
      return hist
    }, Array.from({ length: 12 }, () => 0))
    const minor = Array.from({ length: 12 }, () => 0)
    minor[2] = 6
    minor[5] = 3
    minor[9] = 4
    minor[4] = 1
    minor[7] = 2
    minor[10] = 2
    minor[0] = 1
    expect(inferMode(major).mode).toBe('major')
    expect(inferMode(major).tonicName).toBe('C')
    expect(inferMode(minor).mode).toBe('minor')
    expect(inferMode(minor).tonicName).toBe('D')
  })

  it('names lively, tender, tense, somber, and restless from the same formula', () => {
    expect(scoreMood({ mode: 'major', tempoBpm: 140, meanMidi: 67, dissonance: 0.1 }).word).toBe('lively')
    expect(scoreMood({ mode: 'major', tempoBpm: 70, meanMidi: 60, dissonance: 0.1 }).word).toBe('tender')
    expect(scoreMood({ mode: 'minor', tempoBpm: 150, meanMidi: 70, dissonance: 0.2 }).word).toBe('tense')
    expect(scoreMood({ mode: 'minor', tempoBpm: 60, meanMidi: 52, dissonance: 0.15 }).word).toBe('somber')
    expect(scoreMood({ mode: 'major', tempoBpm: 160, meanMidi: 70, dissonance: 0.7 }).word).toBe('restless')
  })

  it('finds a cluster more dissonant than a major arpeggio', () => {
    const line = (names: string[]) =>
      names.map((name, index) => ({
        frequency: noteToFrequency(name),
        start: index * 0.5,
        duration: 0.45,
        velocity: 1,
        measure: 1,
        section: 'A',
      }))
    expect(meanDissonance(line(['C4', 'C#4', 'D4']))).toBeGreaterThan(meanDissonance(line(['C4', 'E4', 'G4'])))
  })
})

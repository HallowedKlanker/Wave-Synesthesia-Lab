import { describe, expect, it } from 'vitest'
import { A4_HZ } from './constants'
import {
  describeCents,
  frequencyToMidi,
  frequencyToNearestNote,
  midiToFrequency,
  noteToFrequency,
  parseNote,
} from './notes'

describe('equal temperament', () => {
  it('pins A4 at 440 Hz and MIDI 69', () => {
    expect(noteToFrequency('A4')).toBe(A4_HZ)
    expect(frequencyToMidi(440)).toBeCloseTo(69, 10)
    expect(midiToFrequency(69)).toBe(A4_HZ)
  })

  it('places middle C at MIDI 60', () => {
    const c4 = noteToFrequency('C4')
    expect(c4).toBeCloseTo(440 * 2 ** ((60 - 69) / 12), 10)
    expect(c4).toBeCloseTo(261.6255653005986, 8)
    expect(frequencyToNearestNote(c4).label).toBe('C4')
    expect(frequencyToNearestNote(c4).cents).toBeCloseTo(0, 6)
  })

  it('treats sharps and flats as the same pitch', () => {
    expect(noteToFrequency('C#4')).toBeCloseTo(noteToFrequency('Db4'), 10)
    expect(noteToFrequency('F#5')).toBeCloseTo(noteToFrequency('Gb5'), 10)
    expect(noteToFrequency('Bb3')).toBeCloseTo(noteToFrequency('A#3'), 10)
    expect(parseNote('C♯4')?.label).toBe('C#4')
    expect(parseNote('D♭4')?.label).toBe('Db4')
    expect(parseNote('f#5')?.frequency).toBeCloseTo(noteToFrequency('F#5'), 10)
  })

  it('parses F#5 in the octave above F#4', () => {
    expect(noteToFrequency('F#5')).toBeCloseTo(noteToFrequency('F#4') * 2, 8)
    expect(noteToFrequency('F#5')).toBeCloseTo(440 * 2 ** (9 / 12), 8)
  })

  it('reports cents sharp and flat of the nearest note', () => {
    const sharp = 440 * 2 ** (40 / 1200)
    const nearest = frequencyToNearestNote(sharp)
    expect(nearest.label).toBe('A4')
    expect(nearest.cents).toBeCloseTo(40, 6)
    expect(describeCents(nearest.cents)).toBe('40.0¢ sharp')

    const flat = 440 * 2 ** (-30 / 1200)
    const low = frequencyToNearestNote(flat)
    expect(low.label).toBe('A4')
    expect(low.cents).toBeCloseTo(-30, 6)
    expect(describeCents(low.cents)).toBe('30.0¢ flat')
  })

  it('rounds a pitch exactly halfway up to the sharper note', () => {
    const halfway = 440 * 2 ** (50 / 1200)
    const nearest = frequencyToNearestNote(halfway)
    expect(nearest.sharpLabel).toBe('A#4')
    expect(nearest.flatLabel).toBe('Bb4')
    expect(nearest.cents).toBeCloseTo(-50, 6)
  })

  it('rejects names that are not scientific pitch', () => {
    expect(parseNote('H4')).toBeNull()
    expect(parseNote('C#')).toBeNull()
    expect(parseNote('')).toBeNull()
    expect(parseNote('4')).toBeNull()
    expect(() => noteToFrequency('hello')).toThrow()
    expect(() => frequencyToMidi(0)).toThrow()
    expect(() => frequencyToMidi(-20)).toThrow()
  })
})

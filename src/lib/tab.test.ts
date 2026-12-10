import { describe, expect, it } from 'vitest'
import { noteToFrequency } from './notes'
import { parseAsciiTab } from './tab'

describe('ASCII guitar tab', () => {
  it('reads frets on the high strings, including two-digit frets', () => {
    const score = parseAsciiTab(`e|0---3---10--
B|--------1---
G|-----------
D|-----------
A|-----------
E|-----------`)
    const eString = score.notes.filter((note) => note.stringNumber === 1)
    expect(eString.map((note) => note.fret)).toEqual([0, 3, 10])
    expect(eString[0].frequency).toBeCloseTo(noteToFrequency('E4'), 5)
    expect(eString[1].frequency).toBeCloseTo(noteToFrequency('G4'), 5)
    expect(eString[2].frequency).toBeCloseTo(noteToFrequency('D5'), 5)
    const chord = score.notes.filter((note) => Math.abs(note.start - eString[2].start) < 1e-6)
    expect(chord.map((note) => note.stringNumber).sort()).toEqual([1, 2])
    expect(chord.find((note) => note.stringNumber === 2)?.frequency).toBeCloseTo(noteToFrequency('C4'), 5)
  })

  it('follows an edited tuning', () => {
    const score = parseAsciiTab('e|0---\nB|----\nG|----\nD|----\nA|----\nE|----', ['D4', 'B3', 'G3', 'D3', 'A2', 'E2'])
    expect(score.notes[0].frequency).toBeCloseTo(noteToFrequency('D4'), 5)
    expect(score.kind).toBe('tab')
  })
})

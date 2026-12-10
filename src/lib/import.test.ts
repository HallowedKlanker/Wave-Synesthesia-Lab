import { describe, expect, it } from 'vitest'
import { parseAbc } from './abc'
import { encodeMidi, parseMidi } from './midi'
import { parseMusicXml } from './musicxml'
import { noteToFrequency } from './notes'
import { ODE_TO_JOY, TWINKLE_XML } from '../samples/pieces'

describe('score import', () => {
  it('reads the Ode to Joy ABC melody in time', () => {
    const score = parseAbc(ODE_TO_JOY)
    expect(score.title).toContain('Ode to Joy')
    expect(score.notes[0].label).toBe('E4')
    expect(score.notes[0].duration).toBeCloseTo(0.5, 5)
    expect(score.notes.filter((note) => note.section === 'B').length).toBeGreaterThan(0)
    expect(score.mode).toBe('major')
  })

  it('round-trips a MIDI note', () => {
    const bytes = encodeMidi([{ midi: 60, startBeat: 0, durBeats: 1, velocity: 100 }], 120)
    const score = parseMidi(bytes)
    expect(score.tempoBpm).toBe(120)
    expect(score.notes).toHaveLength(1)
    expect(score.notes[0].frequency).toBeCloseTo(noteToFrequency('C4'), 5)
    expect(score.notes[0].duration).toBeCloseTo(0.5, 2)
  })

  it('reads Twinkle from MusicXML', () => {
    const score = parseMusicXml(TWINKLE_XML)
    expect(score.title).toContain('Twinkle')
    expect(score.notes[0].label).toBe('C4')
    expect(score.notes[0].duration).toBeCloseTo(0.6, 2)
    expect(score.tempoBpm).toBe(100)
    expect(score.notes.length).toBeGreaterThan(8)
  })
})

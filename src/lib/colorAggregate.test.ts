import { describe, expect, it } from 'vitest'
import { averageColors, blendWeighted, colorDistance, colorTimeline, pieceColor, pitchColor } from './colorAggregate'
import { noteToFrequency } from './notes'

const cyan = pitchColor(noteToFrequency('C#4'))
const orange = pitchColor(noteToFrequency('A4'))

describe('color averaging and blending', () => {
  it('gives a long note more of the blend than an equal average does', () => {
    const notes = [
      { frequency: noteToFrequency('C#4'), start: 0, duration: 1.6, velocity: 1, measure: 1, section: 'A' },
      { frequency: noteToFrequency('A4'), start: 1.6, duration: 0.1, velocity: 1, measure: 1, section: 'A' },
    ]
    const averaged = colorTimeline(notes, 'bar-average')
    const blended = colorTimeline(notes, 'bar-blend')
    expect(averaged).toHaveLength(1)
    expect(blended).toHaveLength(1)
    expect(colorDistance(blended[0].color, cyan)).toBeLessThan(colorDistance(averaged[0].color, cyan))
    expect(colorDistance(averaged[0].color, orange)).toBeLessThan(colorDistance(blended[0].color, orange))
  })

  it('weights a louder short note above a quiet long one when blending', () => {
    const quiet = blendWeighted([
      { color: cyan, weight: 2 },
      { color: orange, weight: 0.1 },
    ])
    const loud = blendWeighted([
      { color: cyan, weight: 0.1 },
      { color: orange, weight: 2 },
    ])
    expect(colorDistance(quiet, cyan)).toBeLessThan(colorDistance(loud, cyan))
  })

  it('keeps one span per onset, per bar, and per section', () => {
    const notes = [
      { frequency: noteToFrequency('C4'), start: 0, duration: 0.5, velocity: 1, measure: 1, section: 'A' },
      { frequency: noteToFrequency('E4'), start: 0.5, duration: 0.5, velocity: 1, measure: 1, section: 'A' },
      { frequency: noteToFrequency('G4'), start: 2, duration: 0.5, velocity: 1, measure: 2, section: 'B' },
    ]
    expect(colorTimeline(notes, 'note')).toHaveLength(3)
    expect(colorTimeline(notes, 'bar-average').map((span) => span.label)).toEqual(['Bar 1', 'Bar 2'])
    expect(colorTimeline(notes, 'section')).toHaveLength(2)
    expect(averageColors([cyan, cyan]).r).toBe(cyan.r)
  })

  it('paints the whole piece toward the note that lasts', () => {
    const color = pieceColor([
      { frequency: noteToFrequency('C#4'), start: 0, duration: 3, velocity: 1, measure: 1, section: 'A' },
      { frequency: noteToFrequency('A4'), start: 3, duration: 0.2, velocity: 1, measure: 2, section: 'A' },
    ])
    expect(colorDistance(color, cyan)).toBeLessThan(colorDistance(color, orange))
  })
})

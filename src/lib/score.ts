import type { TimedNote } from './colorAggregate'
import { pieceColor, paletteFromNotes } from './colorAggregate'
import type { RGB } from './color'
import { inferMode, meanDissonance, meanMidi, pitchClassWeights, scoreMood, type MoodReading } from './mood'

export type ScoreNote = {
  id: string
  frequency: number
  midi: number
  label: string
  start: number
  duration: number
  velocity: number
  measure: number
  section: string
  fret?: number
  stringNumber?: number
  staff?: number
}

export type Score = {
  title: string
  composer: string
  tempoBpm: number
  beatsPerMeasure: number
  beatUnit: number
  mode: 'major' | 'minor' | 'unknown'
  tonicName: string
  notes: ScoreNote[]
  kind: 'staff' | 'tab'
}

export function toTimedNotes(score: Score): TimedNote[] {
  return score.notes.map((note) => ({
    frequency: note.frequency,
    start: note.start,
    duration: note.duration,
    velocity: note.velocity,
    measure: note.measure,
    section: note.section,
  }))
}

export type PieceSummary = {
  title: string
  color: RGB
  palette: RGB[]
  mood: MoodReading
}

export function summarizeScore(score: Score): PieceSummary {
  const timed = toTimedNotes(score)
  const weights = pitchClassWeights(timed)
  const guessed = inferMode(weights)
  const mode = score.mode === 'unknown' ? guessed.mode : score.mode
  const tonicName = score.tonicName || guessed.tonicName
  const mood = scoreMood({
    mode,
    tonicName,
    tempoBpm: score.tempoBpm,
    meanMidi: meanMidi(timed),
    dissonance: meanDissonance(timed),
  })
  return {
    title: score.title,
    color: pieceColor(timed),
    palette: paletteFromNotes(timed, 5),
    mood,
  }
}

export function secondsPerQuarter(tempoBpm: number): number {
  return 60 / Math.max(1, tempoBpm)
}

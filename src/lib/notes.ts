import { A4_HZ, A4_MIDI } from './constants'

export const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const
export const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const

const PITCH_CLASS: Record<string, number> = {
  C: 0,
  'B#': 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  Fb: 4,
  'E#': 5,
  F: 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
  Cb: 11,
}

export type ParsedNote = {
  pc: number
  octave: number
  midi: number
  frequency: number
  label: string
  preferFlats: boolean
}

export function midiToFrequency(midi: number): number {
  return A4_HZ * 2 ** ((midi - A4_MIDI) / 12)
}

export function frequencyToMidi(frequency: number): number {
  if (!(frequency > 0) || !Number.isFinite(frequency)) {
    throw new Error('Frequency must be a positive finite number')
  }
  return A4_MIDI + 12 * Math.log2(frequency / A4_HZ)
}

/** Scientific pitch: C4 is MIDI 60, A4 is MIDI 69. */
export function noteToMidi(pc: number, octave: number): number {
  return (octave + 1) * 12 + pc
}

export function midiToParts(midi: number, preferFlats = false): { pc: number; octave: number; label: string } {
  const rounded = Math.round(midi)
  const pc = ((rounded % 12) + 12) % 12
  const octave = Math.floor(rounded / 12) - 1
  const names = preferFlats ? FLAT_NAMES : SHARP_NAMES
  return { pc, octave, label: names[pc] + String(octave) }
}

export function parseNote(input: string): ParsedNote | null {
  const trimmed = input.trim().replace(/♯/g, '#').replace(/♭/g, 'b').replace(/\s+/g, '')
  const match = trimmed.match(/^([A-Ga-g])([#bB]?)(-?\d+)$/)
  if (!match) return null
  const letter = match[1].toUpperCase()
  const accidentalRaw = match[2]
  const accidental = accidentalRaw === 'B' || accidentalRaw === 'b' ? 'b' : accidentalRaw
  const octave = Number(match[3])
  if (!Number.isInteger(octave)) return null
  const key = letter + accidental
  const pc = PITCH_CLASS[key]
  if (pc === undefined) return null
  const preferFlats = accidental === 'b'
  const midi = noteToMidi(pc, octave)
  const label = (preferFlats ? FLAT_NAMES : SHARP_NAMES)[pc] + String(octave)
  return {
    pc,
    octave,
    midi,
    frequency: midiToFrequency(midi),
    label,
    preferFlats,
  }
}

export function noteToFrequency(name: string): number {
  const parsed = parseNote(name)
  if (!parsed) throw new Error(`Not a note name: ${name}`)
  return parsed.frequency
}

export type NearestNote = {
  midi: number
  pc: number
  octave: number
  label: string
  flatLabel: string
  sharpLabel: string
  frequency: number
  cents: number
}

/**
 * Equal-tempered nearest note. `cents` is positive when the tone is sharp of that note.
 * A value exactly halfway between two notes rounds upward (toward the sharper note).
 */
export function frequencyToNearestNote(frequency: number): NearestNote {
  const midiFloat = frequencyToMidi(frequency)
  const midi = Math.round(midiFloat)
  const cents = (midiFloat - midi) * 100
  const sharp = midiToParts(midi, false)
  const flat = midiToParts(midi, true)
  return {
    midi,
    pc: sharp.pc,
    octave: sharp.octave,
    label: sharp.label,
    flatLabel: flat.label,
    sharpLabel: sharp.label,
    frequency: midiToFrequency(midi),
    cents,
  }
}

export function describeCents(cents: number): string {
  const abs = Math.abs(cents)
  if (abs < 0.5) return 'in tune'
  return `${abs.toFixed(1)}¢ ${cents > 0 ? 'sharp' : 'flat'}`
}

export function prettifyNote(label: string): string {
  return label.replace(/#/g, '♯').replace(/b/g, '♭')
}

export type PianoKey = {
  midi: number
  pc: number
  octave: number
  name: string
  frequency: number
  black: boolean
}

const BLACK_PCS = new Set([1, 3, 6, 8, 10])

export function pianoKeys(startMidi = 48, endMidi = 72): PianoKey[] {
  const keys: PianoKey[] = []
  for (let midi = startMidi; midi <= endMidi; midi++) {
    const parts = midiToParts(midi, false)
    keys.push({
      midi,
      pc: parts.pc,
      octave: parts.octave,
      name: parts.label,
      frequency: midiToFrequency(midi),
      black: BLACK_PCS.has(parts.pc),
    })
  }
  return keys
}

export function formatHz(hz: number): string {
  if (!Number.isFinite(hz)) return '—'
  const abs = Math.abs(hz)
  if (abs >= 1e12) return `${(hz / 1e12).toFixed(3)} THz`
  if (abs >= 1e9) return `${(hz / 1e9).toFixed(3)} GHz`
  if (abs >= 1e6) return `${(hz / 1e6).toFixed(3)} MHz`
  if (abs >= 10_000) return `${(hz / 1000).toFixed(2)} kHz`
  if (abs >= 100) return `${hz.toFixed(2)} Hz`
  return `${hz.toFixed(3)} Hz`
}

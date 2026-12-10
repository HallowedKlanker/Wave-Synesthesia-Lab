import { midiToFrequency, SHARP_NAMES } from './notes'
import type { Score, ScoreNote } from './score'

const STEPS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const SHARPS = ['F', 'C', 'G', 'D', 'A', 'E', 'B']
const FLATS = ['B', 'E', 'A', 'D', 'G', 'C', 'F']
const MAJOR_FIFTHS: Record<string, number> = {
  C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, 'F#': 6, 'C#': 7,
  F: -1, Bb: -2, Eb: -3, Ab: -4, Db: -5, Gb: -6, Cb: -7,
}
const MINOR_FIFTHS: Record<string, number> = {
  A: 0, E: 1, B: 2, 'F#': 3, 'C#': 4, 'G#': 5, 'D#': 6,
  D: -1, G: -2, C: -3, F: -4, Bb: -5, Eb: -6,
}

function signature(fifths: number): Map<string, number> {
  const map = new Map<string, number>()
  if (fifths > 0) for (let i = 0; i < fifths && i < SHARPS.length; i++) map.set(SHARPS[i], 1)
  if (fifths < 0) for (let i = 0; i < -fifths && i < FLATS.length; i++) map.set(FLATS[i], -1)
  return map
}

function midiOf(letter: string, alter: number, octave: number): number {
  let semi = STEPS[letter] + alter
  let oct = octave
  while (semi >= 12) {
    semi -= 12
    oct += 1
  }
  while (semi < 0) {
    semi += 12
    oct -= 1
  }
  return (oct + 1) * 12 + semi
}

/**
 * A practical subset of ABC: headers T, M, L, Q, K, C, parts P:,
 * notes, octave marks, accidentals, durations, chords, and bar lines.
 */
export function parseAbc(source: string): Score {
  const lines = source.split(/\r?\n/)
  let title = 'ABC tune'
  let composer = ''
  let meter = '4/4'
  let unitQuarters = 0.5
  let explicitUnit = false
  let tempoBpm = 120
  let mode: 'major' | 'minor' = 'major'
  let tonicName = 'C'
  let fifths = 0
  const body: string[] = []
  let inBody = false
  for (const raw of lines) {
    const line = raw.replace(/%.*$/, '').trim()
    if (!line) continue
    const header = line.match(/^([A-Za-z]):\s*(.*)$/)
    if (!inBody && header && 'XTMQLKC'.includes(header[1].toUpperCase())) {
      const key = header[1].toUpperCase()
      const value = header[2].trim()
      if (key === 'T') title = value
      if (key === 'C') composer = value
      if (key === 'M') meter = value
      if (key === 'L') {
        const frac = value.match(/(\d+)\s*\/\s*(\d+)/)
        if (frac) {
          unitQuarters = (4 * Number(frac[1])) / Number(frac[2])
          explicitUnit = true
        }
      }
      if (key === 'Q') {
        const named = value.match(/=\s*(\d+)/)
        const plain = value.match(/^(\d+)$/)
        tempoBpm = Number(named?.[1] ?? plain?.[1] ?? 120)
      }
      if (key === 'K') {
        const found = value.match(/^([A-G][#b]?)(m|min|minor|maj|major)?/i)
        if (found) {
          tonicName = found[1][0].toUpperCase() + found[1].slice(1)
          const minor = !!found[2] && found[2].toLowerCase().startsWith('m')
          mode = minor ? 'minor' : 'major'
          fifths = (minor ? MINOR_FIFTHS : MAJOR_FIFTHS)[tonicName] ?? 0
        }
      }
      continue
    }
    inBody = true
    body.push(line)
  }
  if (!explicitUnit) unitQuarters = 0.5
  const meterMatch = meter.match(/(\d+)\s*\/\s*(\d+)/)
  const beatsPerMeasure = meterMatch ? Number(meterMatch[1]) : 4
  const beatUnit = meterMatch ? Number(meterMatch[2]) : 4
  const text = body.join('\n')
  const sig = signature(fifths)
  const barAcc = new Map<string, number>()
  const notes: ScoreNote[] = []
  let cursor = 0
  let measure = 1
  let section = 'A'
  let id = 0
  const quarter = 60 / tempoBpm
  let i = 0

  const peek = () => text[i] ?? ''
  const eat = () => text[i++] ?? ''

  function readLength(): number {
    let num = ''
    while (peek() >= '0' && peek() <= '9') num += eat()
    if (peek() === '/') {
      eat()
      let den = ''
      while (peek() >= '0' && peek() <= '9') den += eat()
      const n = num ? Number(num) : 1
      const d = den ? Number(den) : 2
      return n / d
    }
    return num ? Number(num) : 1
  }

  function readOne(applyLength: boolean): { midi: number; label: string; mult: number } | null {
    let explicit: number | null = null
    if (peek() === '^') {
      explicit = 0
      while (peek() === '^') {
        explicit += 1
        eat()
      }
    } else if (peek() === '_') {
      explicit = 0
      while (peek() === '_') {
        explicit -= 1
        eat()
      }
    } else if (peek() === '=') {
      explicit = 0
      eat()
    }
    const letter = peek()
    if (!/[A-Ga-g]/.test(letter)) return null
    eat()
    const name = letter.toUpperCase()
    let octave = letter === letter.toUpperCase() ? 4 : 5
    while (peek() === "'") {
      octave += 1
      eat()
    }
    while (peek() === ',') {
      octave -= 1
      eat()
    }
    const mult = applyLength ? readLength() : 1
    const alter = explicit !== null ? explicit : (barAcc.get(name) ?? sig.get(name) ?? 0)
    if (explicit !== null) barAcc.set(name, explicit)
    const midi = midiOf(name, alter, octave)
    const pc = ((midi % 12) + 12) % 12
    const label = SHARP_NAMES[pc] + String(Math.floor(midi / 12) - 1)
    return { midi, label, mult }
  }

  while (i < text.length) {
    const ch = peek()
    if (ch === ' ' || ch === '\n' || ch === '\r' || ch === '\t') {
      eat()
      continue
    }
    if (ch === '%' ) {
      while (peek() && peek() !== '\n') eat()
      continue
    }
    if ((ch === 'P' || ch === 'p') && text[i + 1] === ':') {
      eat()
      eat()
      let name = ''
      while (peek() && peek() !== '\n' && peek() !== '|') name += eat()
      section = name.trim() || section
      continue
    }
    if (ch === '|') {
      eat()
      if (peek() === '|') {
        eat()
        section = section === 'A' ? 'B' : `${section}+`
      }
      while (peek() === ':' || peek() === '|' || peek() === ']') eat()
      measure += 1
      barAcc.clear()
      continue
    }
    if (ch === '[') {
      eat()
      const chord: { midi: number; label: string }[] = []
      while (peek() && peek() !== ']') {
        const note = readOne(false)
        if (!note) {
          eat()
          continue
        }
        chord.push(note)
      }
      if (peek() === ']') eat()
      const mult = readLength()
      const duration = mult * unitQuarters * quarter
      for (const note of chord) {
        notes.push({
          id: `abc-${id++}`,
          frequency: midiToFrequency(note.midi),
          midi: note.midi,
          label: note.label,
          start: cursor,
          duration,
          velocity: 0.8,
          measure,
          section,
        })
      }
      cursor += duration
      continue
    }
    if (ch === 'z' || ch === 'Z' || ch === 'x') {
      eat()
      cursor += readLength() * unitQuarters * quarter
      continue
    }
    const note = readOne(true)
    if (!note) {
      eat()
      continue
    }
    const duration = note.mult * unitQuarters * quarter
    notes.push({
      id: `abc-${id++}`,
      frequency: midiToFrequency(note.midi),
      midi: note.midi,
      label: note.label,
      start: cursor,
      duration,
      velocity: 0.8,
      measure,
      section,
    })
    cursor += duration
  }

  return {
    title,
    composer,
    tempoBpm,
    beatsPerMeasure,
    beatUnit,
    mode,
    tonicName,
    notes,
    kind: 'staff',
  }
}

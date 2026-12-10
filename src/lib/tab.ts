import { noteToFrequency, noteToMidi, parseNote, type ParsedNote } from './notes'
import type { Score, ScoreNote } from './score'

/** High string first, matching a tab that prints e on the top line. */
export const STANDARD_TUNING = ['E4', 'B3', 'G3', 'D3', 'A2', 'E2']

function tuningMidis(names: string[]): number[] {
  return names.map((name) => {
    const parsed = parseNote(name)
    if (!parsed) throw new Error(`Unknown tuning note ${name}`)
    return parsed.midi
  })
}

function isTabLine(line: string): boolean {
  return /\|/.test(line) && /^[A-Ga-g#b]?\s*\|/.test(line.trim()) && /[-0-9|]{4,}/.test(line)
}

/**
 * Plain-text guitar tab. Each character column is a 16th note.
 * A fret number of 10 or more occupies extra columns but only one time step.
 * `|` starts a new measure and does not take time.
 */
export function parseAsciiTab(source: string, tuningNames: string[] = STANDARD_TUNING): Score {
  const midis = tuningMidis(tuningNames)
  const tempoBpm = 96
  const columnSeconds = 60 / tempoBpm / 4
  const lines = source.split(/\r?\n/)
  const notes: ScoreNote[] = []
  let measure = 1
  let section = 'A'
  let time = 0
  let index = 0
  let id = 0
  while (index < lines.length) {
    if (!isTabLine(lines[index])) {
      index += 1
      continue
    }
    const system: string[] = []
    while (index < lines.length && isTabLine(lines[index])) {
      system.push(lines[index])
      index += 1
    }
    const bodies = system.slice(0, midis.length).map((line) => {
      const pipe = line.indexOf('|')
      return line.slice(pipe + 1)
    })
    const width = bodies.reduce((max, body) => Math.max(max, body.length), 0)
    const stringEvents: { step: number; fret: number; stringNumber: number; measure: number; section: string }[] = []
    let col = 0
    let step = 0
    while (col < width) {
      const marker = bodies[0]?.[col] ?? '-'
      if (marker === '|') {
        measure += 1
        if (bodies[0]?.[col + 1] === '|') section = section === 'A' ? 'B' : `${section}+`
        col += 1
        continue
      }
      let span = 1
      for (let stringIndex = 0; stringIndex < bodies.length; stringIndex++) {
        const ch = bodies[stringIndex]?.[col] ?? '-'
        if (ch < '0' || ch > '9') continue
        let fretText = ch
        let look = col + 1
        while ((bodies[stringIndex]?.[look] ?? '') >= '0' && (bodies[stringIndex]?.[look] ?? '') <= '9') {
          fretText += bodies[stringIndex][look]
          look += 1
        }
        span = Math.max(span, fretText.length)
        stringEvents.push({
          step,
          fret: Number(fretText),
          stringNumber: stringIndex + 1,
          measure,
          section,
        })
      }
      step += 1
      col += span
    }
    const byString = new Map<number, typeof stringEvents>()
    for (const event of stringEvents) {
      const list = byString.get(event.stringNumber) ?? []
      list.push(event)
      byString.set(event.stringNumber, list)
    }
    for (const events of byString.values()) {
      events.sort((a, b) => a.step - b.step)
      for (let i = 0; i < events.length; i++) {
        const event = events[i]
        const next = events[i + 1]
        const columns = next ? Math.max(1, next.step - event.step) : 4
        const midi = midis[event.stringNumber - 1] + event.fret
        const parsed = midiToParsed(midi)
        notes.push({
          id: `tab-${id++}`,
          frequency: parsed.frequency,
          midi,
          label: parsed.label,
          start: time + event.step * columnSeconds,
          duration: columns * columnSeconds,
          velocity: 0.8,
          measure: event.measure,
          section: event.section,
          fret: event.fret,
          stringNumber: event.stringNumber,
        })
      }
    }
    time += step * columnSeconds
  }
  notes.sort((a, b) => a.start - b.start || a.stringNumber! - b.stringNumber!)
  return {
    title: 'Guitar tab',
    composer: '',
    tempoBpm,
    beatsPerMeasure: 4,
    beatUnit: 4,
    mode: 'unknown',
    tonicName: '',
    notes,
    kind: 'tab',
  }
}

function midiToParsed(midi: number): ParsedNote {
  const name = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][((midi % 12) + 12) % 12]
  const octave = Math.floor(midi / 12) - 1
  const parsed = parseNote(name + String(octave))
  if (!parsed) {
    return { pc: 0, octave: 4, midi, frequency: noteToFrequency('C4'), label: 'C4', preferFlats: false }
  }
  return { ...parsed, midi, frequency: noteToFrequency(parsed.label) }
}

export { noteToMidi }

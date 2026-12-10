import { midiToFrequency, SHARP_NAMES } from './notes'
import type { Score, ScoreNote } from './score'
import { spell, type OmrNote, type OmrStaff } from './omr'

const NAMES = ['C', 'D', 'E', 'F', 'G', 'A', 'B']
const PCS = [0, 2, 4, 5, 7, 9, 11]

function escapeXml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

export function omrToScore(notes: OmrNote[], title = 'Scanned score', staves: OmrStaff[] = []): Score {
  const ordered = [...notes].sort((a, b) => a.system - b.system || (a.measure ?? 0) - (b.measure ?? 0) || a.x - b.x || a.staffIndex - b.staffIndex)
  const beats = staves[0]?.beats || 4
  const beatType = staves[0]?.beatType || 4
  const quarter = 0.5
  let beat = 0
  const scoreNotes: ScoreNote[] = []
  let index = 0
  while (index < ordered.length) {
    const note = ordered[index]
    const spacing = staves.find((staff) => staff.index === note.staffIndex)?.spacing ?? 14
    const slot = [note]
    let next = index + 1
    while (
      next < ordered.length &&
      ordered[next].system === note.system &&
      Math.abs(ordered[next].x - note.x) < spacing * 0.75 &&
      note.kind !== 'rest' &&
      ordered[next].kind !== 'rest'
    ) {
      slot.push(ordered[next])
      next += 1
    }
    const duration = Math.max(...slot.map((item) => item.durationBeats))
    const measure = note.measure || 1 + Math.floor(beat / beats)
    if (note.kind !== 'rest') {
      for (const item of slot) {
        const spelled = spell(item.clef, item.stepFromTop, item.accidental)
        scoreNotes.push({
          id: item.id || `scan-${scoreNotes.length}`,
          frequency: midiToFrequency(spelled.midi),
          midi: spelled.midi,
          label: SHARP_NAMES[((spelled.midi % 12) + 12) % 12] + String(Math.floor(spelled.midi / 12) - 1),
          start: beat * quarter,
          duration: Math.max(0.05, item.durationBeats * quarter),
          velocity: 0.85,
          measure,
          section: 'Scan',
          staff: item.clef === 'bass' ? 2 : 1,
        })
      }
    }
    beat += duration
    index = next
  }
  return {
    title,
    composer: '',
    tempoBpm: 120,
    beatsPerMeasure: beats,
    beatUnit: beatType,
    mode: 'unknown',
    tonicName: '',
    notes: scoreNotes,
    kind: 'staff',
  }
}

function durationName(beats: number): string {
  if (beats >= 3.5) return 'whole'
  if (beats >= 1.75) return 'half'
  if (beats >= 0.875) return 'quarter'
  if (beats >= 0.4) return 'eighth'
  return '16th'
}

export function omrToMusicXml(notes: OmrNote[], staves: OmrStaff[], title = 'Scanned score'): string {
  const ordered = [...notes].sort((a, b) => a.system - b.system || (a.measure ?? 1) - (b.measure ?? 1) || a.x - b.x || a.staffIndex - b.staffIndex)
  const fifths = staves[0]?.fifths ?? 0
  const beats = staves[0]?.beats || 4
  const beatType = staves[0]?.beatType || 4
  const bass = staves.some((staff) => staff.clef === 'bass')
  const divisions = 4
  const measures = new Map<number, OmrNote[]>()
  for (const note of ordered) {
    const number = note.measure || 1
    const list = measures.get(number) ?? []
    list.push(note)
    measures.set(number, list)
  }
  const numbers = [...measures.keys()].sort((a, b) => a - b)
  const body = numbers
    .map((number, index) => {
      const list = measures.get(number) ?? []
      const header =
        index === 0
          ? `<attributes><divisions>${divisions}</divisions><key><fifths>${fifths}</fifths></key><time><beats>${beats}</beats><beat-type>${beatType}</beat-type></time>${
              bass
                ? '<staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>'
                : '<clef><sign>G</sign><line>2</line></clef>'
            }</attributes>`
          : ''
      const write = (group: OmrNote[], staffNumber: number) => {
        let previousX = -9999
        return group
          .map((note) => {
            const chord = Math.abs(note.x - previousX) < 8 ? '<chord/>' : ''
            previousX = note.x
            const staffTag = bass ? `<staff>${staffNumber}</staff>` : ''
            const quarters = note.durationBeats
            const duration = Math.max(1, Math.round(quarters * divisions))
            if (note.kind === 'rest') return `<note>${staffTag}<rest/><duration>${duration}</duration><type>${durationName(quarters)}</type></note>`
            const spelled = spell(note.clef, note.stepFromTop, note.accidental)
            const alter = note.accidental === 0 ? '' : `<alter>${note.accidental}</alter>`
            return `<note>${chord}${staffTag}<pitch><step>${spelled.step}</step>${alter}<octave>${spelled.octave}</octave></pitch><duration>${duration}</duration><type>${durationName(quarters)}</type></note>`
          })
          .join('')
      }
      const treble = list.filter((note) => note.clef !== 'bass')
      const low = list.filter((note) => note.clef === 'bass')
      const backup = bass && low.length ? `<backup><duration>${beats * divisions}</duration></backup>` : ''
      return `<measure number="${number}">${header}${write(treble, 1)}${backup}${write(low, 2)}</measure>`
    })
    .join('')
  return `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="3.1"><work><work-title>${escapeXml(title)}</work-title></work><part-list><score-part id="P1"><part-name>Music</part-name></score-part></part-list><part id="P1">${body}</part></score-partwise>`
}

export function scoreToMusicXml(score: Score): string {
  const divisions = 2
  const measures = new Map<number, ScoreNote[]>()
  for (const note of score.notes) {
    const list = measures.get(note.measure) ?? []
    list.push(note)
    measures.set(note.measure, list)
  }
  const numbers = [...measures.keys()].sort((a, b) => a - b)
  const body = numbers
    .map((number, index) => {
      const notes = (measures.get(number) ?? []).sort((a, b) => a.start - b.start)
      const header =
        index === 0
          ? `<attributes><divisions>${divisions}</divisions><time><beats>${score.beatsPerMeasure}</beats><beat-type>${score.beatUnit}</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes><direction><sound tempo="${score.tempoBpm}"/></direction>`
          : ''
      const bodyNotes = notes
        .map((note) => {
          const pc = ((note.midi % 12) + 12) % 12
          let letter = 0
          let alter = 0
          for (let i = 0; i < 7; i++) {
            const delta = pc - PCS[i]
            if (delta === 0 || delta === 1) {
              letter = i
              alter = delta
              break
            }
          }
          const octave = Math.floor(note.midi / 12) - 1 - (pc < PCS[letter] ? 1 : 0)
          const quarters = note.duration / (60 / score.tempoBpm)
          const duration = Math.max(1, Math.round(quarters * divisions))
          const alterTag = alter === 0 ? '' : `<alter>${alter}</alter>`
          return `<note><pitch><step>${NAMES[letter]}</step>${alterTag}<octave>${octave}</octave></pitch><duration>${duration}</duration><type>${durationName(quarters)}</type></note>`
        })
        .join('')
      return `<measure number="${number}">${header}${bodyNotes}</measure>`
    })
    .join('')
  return `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="3.1"><work><work-title>${escapeXml(score.title)}</work-title></work><part id="P1">${body}</part></score-partwise>`
}

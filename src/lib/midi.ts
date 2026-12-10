import { midiToFrequency, SHARP_NAMES } from './notes'
import type { Score, ScoreNote } from './score'

function vlq(n: number): number[] {
  let value = Math.max(0, Math.floor(n))
  const bytes = [value & 0x7f]
  value = Math.floor(value / 128)
  while (value > 0) {
    bytes.unshift((value & 0x7f) | 0x80)
    value = Math.floor(value / 128)
  }
  return bytes
}

function ascii(bytes: Uint8Array): string {
  let text = ''
  for (let i = 0; i < bytes.length; i++) text += String.fromCharCode(bytes[i])
  return text
}

export function encodeMidi(
  events: { midi: number; startBeat: number; durBeats: number; velocity?: number }[],
  bpm = 120,
  tpq = 480,
): Uint8Array {
  const uspq = Math.round(60_000_000 / bpm)
  const list: { tick: number; data: number[] }[] = [
    { tick: 0, data: [0xff, 0x51, 0x03, (uspq >> 16) & 0xff, (uspq >> 8) & 0xff, uspq & 0xff] },
    { tick: 0, data: [0xff, 0x58, 0x04, 0x04, 0x02, 0x18, 0x08] },
  ]
  for (const note of events) {
    const on = Math.round(note.startBeat * tpq)
    const off = Math.max(on + 1, Math.round((note.startBeat + note.durBeats) * tpq))
    const vel = note.velocity ?? 90
    list.push({ tick: on, data: [0x90, note.midi & 0x7f, vel & 0x7f] })
    list.push({ tick: off, data: [0x80, note.midi & 0x7f, 0x40] })
  }
  list.sort((a, b) => a.tick - b.tick || a.data[0] - b.data[0])
  const track: number[] = []
  let last = 0
  for (const event of list) {
    for (const byte of vlq(event.tick - last)) track.push(byte)
    for (const byte of event.data) track.push(byte)
    last = event.tick
  }
  track.push(0x00, 0xff, 0x2f, 0x00)
  const header = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, (tpq >> 8) & 0xff, tpq & 0xff]
  const len = track.length
  const trackHead = [0x4d, 0x54, 0x72, 0x6b, (len >>> 24) & 0xff, (len >>> 16) & 0xff, (len >>> 8) & 0xff, len & 0xff]
  return Uint8Array.from([...header, ...trackHead, ...track])
}

export function parseMidi(data: Uint8Array): Score {
  const tag = ascii(data.slice(0, 4))
  if (tag !== 'MThd') throw new Error('Not a MIDI file')
  const tracks = (data[10] << 8) | data[11]
  const division = (data[12] << 8) | data[13]
  if (division & 0x8000) throw new Error('SMPTE MIDI is not supported')
  const tempos: { tick: number; uspq: number }[] = [{ tick: 0, uspq: 500000 }]
  const raw: { midi: number; on: number; off: number; vel: number }[] = []
  const markers: { tick: number; name: string }[] = []
  let beatsPerMeasure = 4
  let title = 'MIDI import'
  let offset = 14
  for (let track = 0; track < tracks && offset + 8 <= data.length; track++) {
    if (ascii(data.slice(offset, offset + 4)) !== 'MTrk') break
    const len = (data[offset + 4] << 24) | (data[offset + 5] << 16) | (data[offset + 6] << 8) | data[offset + 7]
    let p = offset + 8
    const end = Math.min(data.length, p + len)
    let tick = 0
    let status = 0
    const pending = new Map<string, { tick: number; vel: number }>()
    const readVlq = () => {
      let value = 0
      let byte = 0
      do {
        byte = data[p++]
        value = (value << 7) | (byte & 0x7f)
      } while (byte & 0x80 && p <= end)
      return value
    }
    while (p < end) {
      tick += readVlq()
      let byte = data[p]
      if (byte >= 0x80) {
        status = byte
        p += 1
      }
      if (status === 0xff) {
        const type = data[p++]
        const size = readVlq()
        const payload = data.slice(p, p + size)
        p += size
        if (type === 0x51 && size >= 3) tempos.push({ tick, uspq: (payload[0] << 16) | (payload[1] << 8) | payload[2] })
        else if (type === 0x58 && size >= 1) beatsPerMeasure = payload[0] || 4
        else if (type === 0x03) title = ascii(payload) || title
        else if (type === 0x06) markers.push({ tick, name: ascii(payload) || 'Section' })
      } else if (status === 0xf0 || status === 0xf7) {
        p += readVlq()
      } else {
        const kind = status & 0xf0
        const channel = status & 0x0f
        if (kind === 0x90 || kind === 0x80) {
          const note = data[p++]
          const vel = data[p++]
          const key = `${channel}:${note}`
          if (kind === 0x90 && vel > 0) pending.set(key, { tick, vel })
          else {
            const on = pending.get(key)
            if (on) {
              raw.push({ midi: note, on: on.tick, off: tick, vel: on.vel })
              pending.delete(key)
            }
          }
        } else if (kind === 0xc0 || kind === 0xd0) p += 1
        else p += 2
      }
    }
    offset = end
  }
  tempos.sort((a, b) => a.tick - b.tick)
  const tickToSec = (tk: number) => {
    let time = 0
    let last = 0
    let uspq = 500000
    for (const point of tempos) {
      if (point.tick >= tk) break
      time += ((point.tick - last) / division) * (uspq / 1e6)
      uspq = point.uspq
      last = point.tick
    }
    time += ((tk - last) / division) * (uspq / 1e6)
    return time
  }
  const opening = tempos[0]
  const tempoBpm = Math.round(60_000_000 / opening.uspq)
  const quarter = 60 / tempoBpm
  const notes: ScoreNote[] = raw
    .map((note, index) => {
      const start = tickToSec(note.on)
      const end = tickToSec(Math.max(note.off, note.on + 1))
      const beat = start / quarter
      const marker = [...markers].reverse().find((item) => item.tick <= note.on)
      const pc = note.midi % 12
      const octave = Math.floor(note.midi / 12) - 1
      return {
        id: `mid-${index}`,
        frequency: midiToFrequency(note.midi),
        midi: note.midi,
        label: SHARP_NAMES[pc] + String(octave),
        start,
        duration: Math.max(0.05, end - start),
        velocity: note.vel / 127,
        measure: 1 + Math.floor(beat / beatsPerMeasure),
        section: marker?.name || 'Piece',
      }
    })
    .sort((a, b) => a.start - b.start)
  return {
    title,
    composer: '',
    tempoBpm,
    beatsPerMeasure,
    beatUnit: 4,
    mode: 'unknown',
    tonicName: '',
    notes,
    kind: 'staff',
  }
}

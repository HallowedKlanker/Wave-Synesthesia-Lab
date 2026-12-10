import { unzipSync } from 'fflate'
import { midiToFrequency, SHARP_NAMES } from './notes'
import type { Score, ScoreNote } from './score'

const STEPS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }

function utf8(bytes: Uint8Array): string {
  let raw = ''
  for (let i = 0; i < bytes.length; i++) raw += String.fromCharCode(bytes[i])
  try {
    return decodeURIComponent(escape(raw))
  } catch {
    return raw
  }
}

function inner(block: string, tag: string): string | null {
  const match = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`))
  return match ? match[1].trim() : null
}

export function parseMusicXml(xml: string): Score {
  const title = inner(xml, 'work-title') || inner(xml, 'movement-title') || 'MusicXML score'
  const composer = inner(xml, 'creator') || ''
  let divisions = 1
  let beats = 4
  let beatType = 4
  let fifths = 0
  let mode: Score['mode'] = 'major'
  let tempo = 120
  const notes: ScoreNote[] = []
  const measureRe = /<measure\b([^>]*)>([\s\S]*?)<\/measure>/g
  const measureBlocks: { attrs: string; body: string }[] = []
  let found: RegExpExecArray | null
  while ((found = measureRe.exec(xml))) measureBlocks.push({ attrs: found[1], body: found[2] })
  let measure = 1
  let cursor = 0
  let section = 'Piece'
  let id = 0
  for (const item of measureBlocks) {
    const block = item.attrs + item.body
    const number = item.attrs.match(/number="(\d+)"/)
    if (number) measure = Number(number[1])
    const div = inner(block, 'divisions')
    if (div) divisions = Number(div) || 1
    const beatText = inner(block, 'beats')
    const typeText = inner(block, 'beat-type')
    if (beatText) beats = Number(beatText) || beats
    if (typeText) beatType = Number(typeText) || beatType
    const fifthText = inner(block, 'fifths')
    if (fifthText) fifths = Number(fifthText) || 0
    const modeText = inner(block, 'mode')
    if (modeText) mode = modeText.toLowerCase().startsWith('min') ? 'minor' : 'major'
    const tempoText = block.match(/<sound[^>]*tempo="([\d.]+)"/)
    if (tempoText) tempo = Number(tempoText[1]) || tempo
    const rehearsal = inner(block, 'rehearsal')
    if (rehearsal) section = rehearsal
    const quarter = 60 / tempo
    const chunks = block.split(/<note\b[^>]*>/).slice(1)
    for (const chunk of chunks) {
      const body = chunk.split('</note>')[0]
      const durText = inner(body, 'duration')
      const quarters = durText ? Number(durText) / divisions : 1
      const seconds = quarters * quarter
      if (/<backup\b/.test(body)) {
        cursor = Math.max(0, cursor - seconds)
        continue
      }
      if (/<forward\b/.test(body)) {
        cursor += seconds
        continue
      }
      const chord = /<chord\b/.test(body)
      const start = chord ? notes.length ? notes[notes.length - 1].start : cursor : cursor
      if (/<rest\b/.test(body)) {
        if (!chord) cursor += seconds
        continue
      }
      const step = inner(body, 'step') || 'C'
      const alter = Number(inner(body, 'alter') || 0)
      const octave = Number(inner(body, 'octave') || 4)
      let semi = (STEPS[step] ?? 0) + alter
      let oct = octave
      while (semi >= 12) {
        semi -= 12
        oct += 1
      }
      while (semi < 0) {
        semi += 12
        oct -= 1
      }
      const midi = (oct + 1) * 12 + semi
      notes.push({
        id: `xml-${id++}`,
        frequency: midiToFrequency(midi),
        midi,
        label: SHARP_NAMES[((midi % 12) + 12) % 12] + String(oct),
        start,
        duration: Math.max(0.05, seconds),
        velocity: 0.8,
        measure,
        section,
      })
      if (!chord) cursor += seconds
    }
    measure += 1
  }
  const tonicName = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#', 'F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cb'][
    fifths >= 0 ? fifths : 8 + -fifths - 1
  ] ?? 'C'
  return {
    title,
    composer,
    tempoBpm: tempo,
    beatsPerMeasure: beats,
    beatUnit: beatType,
    mode,
    tonicName: mode === 'minor' ? `${tonicName} minor` : tonicName,
    notes,
    kind: 'staff',
  }
}

export function parseMusicXmlBytes(data: Uint8Array, filename = ''): Score {
  const zipped = filename.toLowerCase().endsWith('.mxl') || (data[0] === 0x50 && data[1] === 0x4b)
  if (!zipped) return parseMusicXml(utf8(data))
  const files = unzipSync(data)
  for (const path of Object.keys(files)) {
    if (path.endsWith('.xml') && !path.includes('META-INF')) return parseMusicXml(utf8(files[path]))
  }
  throw new Error('No score XML inside that .mxl file')
}

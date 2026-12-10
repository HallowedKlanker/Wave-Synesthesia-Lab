import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PNG } from 'pngjs'
import { describe, expect, it } from 'vitest'
import { parseMusicXml } from './musicxml'
import { scoreToMusicXml, omrToScore } from './musicxmlExport'
import { cycleDuration, rasterFromRgba, recognizeScore, setAccidental, shiftDiatonic, spell, type Raster } from './omr'

const fixtureDir = resolve(dirname(fileURLToPath(import.meta.url)), '../samples/scores')
const engravedDir = resolve(dirname(fileURLToPath(import.meta.url)), '../samples/fixtures')

function blank(width: number, height: number): Raster {
  return { width, height, gray: new Uint8Array(width * height) }
}

function dot(raster: Raster, x: number, y: number) {
  const xx = Math.round(x)
  const yy = Math.round(y)
  if (xx < 0 || yy < 0 || xx >= raster.width || yy >= raster.height) return
  raster.gray[yy * raster.width + xx] = 255
}

function staff(raster: Raster, top: number, spacing: number) {
  for (let line = 0; line < 5; line++) {
    const y = top + line * spacing
    for (let x = 24; x < raster.width - 16; x++) {
      dot(raster, x, y)
      dot(raster, x, y + 1)
    }
  }
}

function head(raster: Raster, cx: number, cy: number, spacing: number, filled: boolean) {
  const rx = spacing * 0.62
  const ry = spacing * 0.45
  for (let y = -Math.ceil(ry); y <= ry; y++) {
    for (let x = -Math.ceil(rx); x <= rx; x++) {
      const ellipse = (x / rx) ** 2 + (y / ry) ** 2
      if (filled ? ellipse <= 1 : ellipse <= 1 && ellipse >= 0.42) dot(raster, cx + x, cy + y)
    }
  }
}

function stem(raster: Raster, cx: number, cy: number, spacing: number) {
  const x = cx + spacing * 0.48
  for (let y = cy - spacing * 2.1; y <= cy; y++) dot(raster, x, y)
}

function rotate(src: Raster, degrees: number): Raster {
  const rad = (degrees * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const out = blank(src.width, src.height)
  const cx = src.width / 2
  const cy = src.height / 2
  for (let y = 0; y < src.height; y++) {
    for (let x = 0; x < src.width; x++) {
      const dx = x - cx
      const dy = y - cy
      const sx = Math.round(cx + dx * cos + dy * sin)
      const sy = Math.round(cy - dx * sin + dy * cos)
      out.gray[y * src.width + x] = sx >= 0 && sy >= 0 && sx < src.width && sy < src.height ? src.gray[sy * src.width + sx] : 0
    }
  }
  return out
}

function melody(steps: number[], spacing = 16): Raster {
  const raster = blank(720, 220)
  const top = 40
  staff(raster, top, spacing)
  steps.forEach((step, index) => {
    const x = 70 + index * 52
    const y = top + step * (spacing / 2)
    head(raster, x, y, spacing, true)
    stem(raster, x, y, spacing)
  })
  return raster
}

function loadFixture(name: string): Raster {
  const png = PNG.sync.read(readFileSync(resolve(engravedDir, name)))
  return rasterFromRgba(png.width, png.height, png.data)
}

function loadPng(name: string): Raster {
  const png = PNG.sync.read(readFileSync(resolve(fixtureDir, name)))
  return rasterFromRgba(png.width, png.height, png.data)
}

function shrink(src: Raster, maxEdge: number): Raster {
  const scale = Math.min(1, maxEdge / Math.max(src.width, src.height))
  if (scale === 1) return src
  const width = Math.max(1, Math.round(src.width * scale))
  const height = Math.max(1, Math.round(src.height * scale))
  const gray = new Uint8Array(width * height)
  for (let y = 0; y < height; y++) {
    const y0 = Math.floor((y / height) * src.height)
    const y1 = Math.max(y0 + 1, Math.floor(((y + 1) / height) * src.height))
    for (let x = 0; x < width; x++) {
      const x0 = Math.floor((x / width) * src.width)
      const x1 = Math.max(x0 + 1, Math.floor(((x + 1) / width) * src.width))
      let ink = 0
      for (let yy = y0; yy < y1; yy++) {
        for (let xx = x0; xx < x1; xx++) ink = Math.max(ink, src.gray[yy * src.width + xx])
      }
      gray[y * width + x] = ink
    }
  }
  return { width, height, gray }
}

function clusterByX<T extends { x: number; midi: number; staffIndex: number; durationBeats: number }>(notes: T[]): T[] {
  const byStaff = new Map<number, T[]>()
  for (const note of notes) {
    const list = byStaff.get(note.staffIndex) ?? []
    list.push(note)
    byStaff.set(note.staffIndex, list)
  }
  const ordered: T[] = []
  byStaff.forEach((list) => {
    const sorted = list.slice().sort((a, b) => a.x - b.x)
    const slots: T[][] = []
    for (const note of sorted) {
      const last = slots[slots.length - 1]
      if (last && Math.abs(last[0].x - note.x) < 12) last.push(note)
      else slots.push([note])
    }
    for (const slot of slots) ordered.push(...slot.slice().sort((a, b) => a.midi - b.midi))
  })
  return ordered
}

function subsequenceHits(detected: number[], expected: number[]): number {
  let i = 0
  for (const midi of detected) {
    if (i < expected.length && midi === expected[i]) i += 1
  }
  return i
}

describe('optical music recognition', () => {
  it('spells treble staff positions', () => {
    expect(spell('treble', 0, 0).midi).toBe(77)
    expect(spell('treble', 8, 0).midi).toBe(64)
    expect(spell('treble', 8, 1).midi).toBe(65)
    expect(spell('bass', 0, 0).midi).toBe(57)
  })

  it('reads a clean single-staff melody', () => {
    const steps = [8, 6, 4, 6, 8, 8, 8]
    const result = recognizeScore(melody(steps))
    expect(result.staves.length).toBe(1)
    expect(result.notes.length).toBe(steps.length)
    const hits = result.notes.filter((note, index) => note.midi === spell('treble', steps[index], 0).midi).length
    expect(hits).toBe(steps.length)
    expect(result.notes.every((note) => note.durationBeats === 1)).toBe(true)
  })

  it('reads a grand staff and a skewed noisy page with measurable accuracy', () => {
    const spacing = 14
    const raster = blank(640, 420)
    staff(raster, 36, spacing)
    staff(raster, 36 + spacing * 8, spacing)
    const treble = [8, 4, 2, 0]
    const bass = [2, 4, 6, 8]
    treble.forEach((step, index) => {
      const x = 80 + index * 70
      const y = 36 + step * (spacing / 2)
      head(raster, x, y, spacing, index % 2 === 0)
      stem(raster, x, y, spacing)
    })
    bass.forEach((step, index) => {
      const x = 80 + index * 70
      const y = 36 + spacing * 8 + step * (spacing / 2)
      head(raster, x, y, spacing, true)
      stem(raster, x, y, spacing)
    })
    const clean = recognizeScore(raster)
    const expected = [
      ...treble.map((step) => spell('treble', step, 0).midi),
      ...bass.map((step) => spell('bass', step, 0).midi),
    ]
    const cleanHits = expected.filter((midi) => clean.notes.some((note) => note.midi === midi)).length
    const skewed = rotate(raster, 6)
    for (let i = 0; i < skewed.gray.length; i += 47) skewed.gray[i] = skewed.gray[i] > 0 ? 0 : 40
    const dirty = recognizeScore(skewed)
    const dirtyHits = expected.filter((midi) => dirty.notes.some((note) => note.midi === midi)).length
    console.log(
      'clean',
      clean.staves.length,
      clean.notes.map((note) => note.midi).join(','),
      'dirty',
      dirty.staves.length,
      dirty.angle.toFixed(1),
      dirty.notes.map((note) => note.midi).join(','),
      dirty.warnings[0] ?? '',
    )
    expect(clean.staves.length).toBe(2)
    expect(cleanHits / expected.length).toBeGreaterThanOrEqual(0.75)
    expect(dirtyHits / expected.length).toBeGreaterThanOrEqual(0.5)
    console.log(
      `OMR grand staff ${cleanHits}/${expected.length} pitches; skewed photo-style ${dirtyHits}/${expected.length}; clean note count ${clean.notes.length}, skewed note count ${dirty.notes.length}`,
    )
  })

  it('measures public-domain pages: a melody, a piano system, and a skewed photo of the melody', () => {
    const twinkle = [60, 60, 67, 67, 69, 69, 67, 65, 65, 64, 64, 62, 62, 60]
    const twinkleUp = [67, 67, 65, 65, 64, 64, 62, 67, 67, 65, 65, 64, 64, 62]
    const expected = [...twinkle, ...twinkleUp, ...twinkle]
    const melody = recognizeScore(shrink(loadPng('twinkle.png'), 1100))
    const melodyHits = subsequenceHits(melody.notes.map((note) => note.midi), expected)
    const skewed = recognizeScore(shrink(rotate(loadPng('twinkle.png'), 6), 1100))
    const skewedHits = subsequenceHits(skewed.notes.map((note) => note.midi), expected)
    const piano = recognizeScore(shrink(loadPng('mozart-k6.png'), 1200))
    console.log(
      `OMR twinkle ${melodyHits}/${expected.length} in-order pitches, ${melody.notes.length} notes, ${melody.staves.length} staves, fifths ${melody.staves.map((staff) => staff.fifths ?? 0).join('/')}; skewed ${skewedHits}/${expected.length}; Mozart ${piano.staves.length} staves`,
    )
    const halfIndexes = new Set([6, 13, 20, 27, 34, 41])
    let matched = 0
    let halfRight = 0
    let halfSeen = 0
    let cursor = 0
    for (const note of melody.notes) {
      if (cursor >= expected.length || note.midi !== expected[cursor]) continue
      if (halfIndexes.has(cursor)) {
        halfSeen += 1
        if (note.durationBeats >= 2) halfRight += 1
      }
      matched += 1
      cursor += 1
    }
    const haydn = recognizeScore(shrink(loadPng('haydn-minuet.png'), 1400))
    console.log(
      `twinkle duration: ${halfRight}/${halfSeen} half notes called half (matched ${matched}); Haydn systems ${haydn.staves.length} staves, ${haydn.notes.length} notes`,
    )
    expect(melody.staves.length).toBe(3)
    expect(melody.staves.every((staff) => (staff.fifths ?? 0) === 0)).toBe(true)
    expect(melodyHits).toBe(42)
    expect(skewedHits).toBe(42)
    expect(piano.staves.length).toBe(2)
    expect(haydn.staves.length).toBe(8)
  })

  it('scores Verovio engravings for pitch and duration', () => {
    const files = ['g-major-beams.png', 'g-major-beams-skewed.png', 'piano-f-major.png']
    for (const file of files) {
      const truth = JSON.parse(readFileSync(resolve(engravedDir, file.replace('.png', '.json')), 'utf8')) as {
        notes: { staff: number; midi: number; beats: number }[]
      }
      const result = recognizeScore(loadFixture(file))
      const detected = result.notes.filter((note) => (note.kind ?? 'note') !== 'rest')
      const ordered = clusterByX(detected)
      let cursor = 0
      let durationHits = 0
      const staffs = [...new Set(truth.notes.map((note) => note.staff))]
      for (const staff of staffs) {
        const expectStaff = truth.notes.filter((note) => note.staff === staff)
        const got = ordered.filter((note) => note.staffIndex === staff)
        let at = 0
        for (const note of got) {
          const expected = expectStaff[at]
          if (!expected || note.midi !== expected.midi) continue
          if (Math.abs(note.durationBeats - expected.beats) < 0.05) durationHits += 1
          at += 1
        }
        cursor += at
      }
      console.log(
        `${file} pitch ${cursor}/${truth.notes.length} duration ${durationHits}/${cursor || 0} detected ${detected.length} staves ${result.staves.length} fifths ${result.staves.map((staff) => staff.fifths ?? 0).join(',')} time ${result.staves.map((staff) => `${staff.beats ?? 4}/${staff.beatType ?? 4}`).join(',')}`,
      )
      if (file.startsWith('g-major-beams.png')) {
        expect(cursor).toBeGreaterThanOrEqual(10)
        expect(durationHits).toBeGreaterThanOrEqual(6)
        expect(result.staves[0].fifths).toBe(1)
        expect(result.staves[0].beats).toBe(4)
      }
      if (file.startsWith('g-major-beams-skewed')) {
        expect(cursor).toBeGreaterThanOrEqual(11)
        expect(result.staves[0].fifths).toBe(1)
      }
      if (file.startsWith('piano')) {
        expect(result.staves.length).toBe(2)
        expect(result.staves[0].fifths).toBe(-1)
        expect(result.staves[1].fifths).toBe(-1)
        expect(cursor).toBeGreaterThanOrEqual(9)
      }
    }
  })

  it('reads one to seven sharps and flats on treble and bass', () => {
    const pages = [
      ['key-treble-1s.png', 1],
      ['key-treble-2s.png', 2],
      ['key-treble-3s.png', 3],
      ['key-treble-4s.png', 4],
      ['key-treble-5s.png', 5],
      ['key-treble-6s.png', 6],
      ['key-treble-7s.png', 7],
      ['key-treble-1b.png', -1],
      ['key-treble-2b.png', -2],
      ['key-treble-3b.png', -3],
      ['key-treble-4b.png', -4],
      ['key-treble-5b.png', -5],
      ['key-treble-6b.png', -6],
      ['key-treble-7b.png', -7],
      ['key-bass-1s.png', 1],
      ['key-bass-2s.png', 2],
      ['key-bass-3s.png', 3],
      ['key-bass-4s.png', 4],
      ['key-bass-5s.png', 5],
      ['key-bass-6s.png', 6],
      ['key-bass-7s.png', 7],
      ['key-bass-1b.png', -1],
      ['key-bass-2b.png', -2],
      ['key-bass-3b.png', -3],
      ['key-bass-4b.png', -4],
      ['key-bass-5b.png', -5],
      ['key-bass-6b.png', -6],
      ['key-bass-7b.png', -7],
    ] as const
    const misses: string[] = []
    for (const [file, fifths] of pages) {
      const result = recognizeScore(loadFixture(file))
      const got = result.staves[0]?.fifths ?? 0
      if (got !== fifths || result.staves[0]?.clef !== (file.includes('bass') ? 'bass' : 'treble')) {
        misses.push(`${file} clef ${result.staves[0]?.clef} fifths ${got}`)
      }
    }
    console.log(misses.length ? `key misses ${misses.join('; ')}` : 'all 28 key signatures')
    expect(misses).toEqual([])
  })

  it('reads in-bar sharps, flats, and naturals, and carries them to the barline', () => {
    const truth = JSON.parse(readFileSync(resolve(engravedDir, 'accidentals-c.json'), 'utf8')) as {
      notes: { midi: number }[]
    }
    const result = recognizeScore(loadFixture('accidentals-c.png'))
    const notes = result.notes.filter((note) => (note.kind ?? 'note') !== 'rest')
    const detected = notes.map((note) => note.midi)
    const hits = subsequenceHits(detected, truth.notes.map((note) => note.midi))
    console.log(
      `accidentals-c fifths ${result.staves.map((staff) => staff.fifths ?? 0).join(',')} pitch ${hits}/${truth.notes.length}`,
    )
    expect(result.staves[0]?.fifths ?? 0).toBe(0)
    expect(hits).toBe(truth.notes.length)
  })

  it('edits a recognized note and exports MusicXML the parser can read back', () => {
    const note = {
      id: 'n',
      staffIndex: 0,
      stepFromTop: 8,
      accidental: 0 as const,
      durationBeats: 1,
      x: 10,
      y: 10,
      midi: 64,
      clef: 'treble' as const,
      system: 0,
    }
    const raised = setAccidental(shiftDiatonic(note, 1), 1)
    expect(raised.midi).toBe(spell('treble', 7, 1).midi)
    expect(cycleDuration(note).durationBeats).toBe(2)
    const xml = scoreToMusicXml(omrToScore([note, raised], 'Scan'))
    const parsed = parseMusicXml(xml)
    expect(parsed.title).toBe('Scan')
    expect(parsed.notes.map((item) => item.midi)).toEqual([note.midi, raised.midi])
  })
})

import { readSymbols, retouch } from './omrPass'

export { retouch }

const LETTER_PC = [0, 2, 4, 5, 7, 9, 11]

export type Clef = 'treble' | 'bass'

export type OmrNote = {
  id: string
  staffIndex: number
  /** Diatonic steps downward from the top line of the staff. Negative means above the staff. */
  stepFromTop: number
  /** Effective alter after the key signature and accidentals earlier in the bar. */
  accidental: -1 | 0 | 1
  /** Glyph printed on this note. Null means none. 0 is an explicit natural. */
  printedAccidental?: -1 | 0 | 1 | null
  /** Length in quarter notes. */
  durationBeats: number
  x: number
  y: number
  midi: number
  clef: Clef
  system: number
  kind?: 'note' | 'rest'
  /** 0 when no barline was found. */
  measure?: number
}

export type OmrStaff = {
  index: number
  top: number
  spacing: number
  clef: Clef
  left: number
  right: number
  system: number
  /** Positive is sharps, negative is flats. */
  fifths?: number
  beats?: number
  beatType?: number
}

export type Raster = {
  width: number
  height: number
  /** 0 is white, 255 is black ink. */
  gray: Uint8Array
}

export type OmrResult = {
  notes: OmrNote[]
  staves: OmrStaff[]
  angle: number
  image: Raster
  warnings: string[]
}

export function spell(clef: Clef, stepFromTop: number, accidental: -1 | 0 | 1): { midi: number; step: string; octave: number } {
  let letter = clef === 'treble' ? 3 : 5
  let octave = clef === 'treble' ? 5 : 3
  const steps = Math.round(stepFromTop)
  const dir = steps >= 0 ? -1 : 1
  for (let i = 0; i < Math.abs(steps); i++) {
    letter += dir
    if (letter < 0) {
      letter = 6
      octave -= 1
    }
    if (letter > 6) {
      letter = 0
      octave += 1
    }
  }
  const names = ['C', 'D', 'E', 'F', 'G', 'A', 'B']
  return { midi: (octave + 1) * 12 + LETTER_PC[letter] + accidental, step: names[letter], octave }
}

export function shiftDiatonic(note: OmrNote, direction: 1 | -1): OmrNote {
  const stepFromTop = note.stepFromTop - direction
  const spelled = spell(note.clef, stepFromTop, note.accidental)
  return { ...note, stepFromTop, midi: spelled.midi }
}

export function setAccidental(note: OmrNote, accidental: -1 | 0 | 1): OmrNote {
  return { ...note, accidental, printedAccidental: accidental, midi: spell(note.clef, note.stepFromTop, accidental).midi }
}

export function setDuration(note: OmrNote, beats: number): OmrNote {
  return { ...note, durationBeats: beats, kind: note.kind ?? 'note' }
}

export function setKeySignature(notes: OmrNote[], staves: OmrStaff[], system: number, fifths: number): { notes: OmrNote[]; staves: OmrStaff[] } {
  const next = staves.map((staff) => (staff.system === system ? { ...staff, fifths } : staff))
  return { notes: retouch(notes, next), staves: next }
}

export function makeRest(staff: OmrStaff, x: number, beats = 1): OmrNote {
  return {
    id: `omr-rest-${Math.round(x)}-${beats}`,
    staffIndex: staff.index,
    stepFromTop: 4,
    accidental: 0,
    printedAccidental: null,
    durationBeats: beats,
    x,
    y: staff.top + staff.spacing * 2,
    midi: 0,
    clef: staff.clef,
    system: staff.system,
    kind: 'rest',
    measure: 0,
  }
}

const DURATIONS = [0.25, 0.5, 1, 2, 4, 1.5, 0.75, 3]

export function cycleDuration(note: OmrNote): OmrNote {
  const index = DURATIONS.findIndex((value) => Math.abs(value - note.durationBeats) < 0.2)
  const next = DURATIONS[(index + 1) % DURATIONS.length] ?? 1
  return { ...note, durationBeats: next }
}

export function setStaffClef(notes: OmrNote[], staves: OmrStaff[], staffIndex: number, clef: Clef): { notes: OmrNote[]; staves: OmrStaff[] } {
  return {
    staves: staves.map((staff) => (staff.index === staffIndex ? { ...staff, clef } : staff)),
    notes: notes.map((note) => {
      if (note.staffIndex !== staffIndex) return note
      return { ...note, clef, midi: spell(clef, note.stepFromTop, note.accidental).midi }
    }),
  }
}

function otsu(gray: Uint8Array): number {
  const hist = new Uint32Array(256)
  for (let i = 0; i < gray.length; i++) hist[gray[i]] += 1
  let sum = 0
  for (let i = 0; i < 256; i++) sum += i * hist[i]
  let sumB = 0
  let weightB = 0
  let best = 0
  let threshold = 128
  const total = gray.length
  for (let i = 0; i < 256; i++) {
    weightB += hist[i]
    if (weightB === 0) continue
    const weightF = total - weightB
    if (weightF === 0) break
    sumB += i * hist[i]
    const meanB = sumB / weightB
    const meanF = (sum - sumB) / weightF
    const between = weightB * weightF * (meanB - meanF) ** 2
    if (between > best) {
      best = between
      threshold = i
    }
  }
  return threshold
}

function toBinary(gray: Uint8Array, threshold: number): Uint8Array {
  const out = new Uint8Array(gray.length)
  for (let i = 0; i < gray.length; i++) out[i] = gray[i] >= threshold ? 1 : 0
  return out
}

function rotate(src: Raster, degrees: number): Raster {
  if (Math.abs(degrees) < 0.2) return src
  const rad = (degrees * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const w = src.width
  const h = src.height
  const cx = w / 2
  const cy = h / 2
  const out = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = x - cx
      const dy = y - cy
      const sx = Math.round(cx + dx * cos + dy * sin)
      const sy = Math.round(cy - dx * sin + dy * cos)
      out[y * w + x] = sx >= 0 && sy >= 0 && sx < w && sy < h ? src.gray[sy * w + sx] : 0
    }
  }
  return { width: w, height: h, gray: out }
}

function rowVariance(gray: Uint8Array, width: number, height: number, threshold: number): number {
  let mean = 0
  const rows = new Float64Array(height)
  for (let y = 0; y < height; y++) {
    let ink = 0
    const start = y * width
    for (let x = 0; x < width; x++) if (gray[start + x] >= threshold) ink += 1
    rows[y] = ink
    mean += ink
  }
  mean /= height
  let variance = 0
  for (let y = 0; y < height; y++) variance += (rows[y] - mean) ** 2
  return variance / height
}

function deskew(src: Raster): { image: Raster; angle: number } {
  const threshold = otsu(src.gray)
  let bestAngle = 0
  let best = rowVariance(src.gray, src.width, src.height, threshold)
  for (let angle = -8; angle <= 8; angle += 1) {
    if (angle === 0) continue
    const turned = rotate(src, angle)
    const score = rowVariance(turned.gray, turned.width, turned.height, threshold)
    if (score > best) {
      best = score
      bestAngle = angle
    }
  }
  if (bestAngle === 0) return { image: src, angle: 0 }
  let fine = bestAngle
  for (let angle = bestAngle - 0.5; angle <= bestAngle + 0.5; angle += 0.5) {
    const turned = rotate(src, angle)
    const score = rowVariance(turned.gray, turned.width, turned.height, threshold)
    if (score > best) {
      best = score
      fine = angle
    }
  }
  return { image: rotate(src, fine), angle: fine }
}

function staffLines(binary: Uint8Array, width: number, height: number): number[] {
  const score = new Float64Array(height)
  for (let y = 1; y < height - 1; y++) {
    let run = 0
    let gap = 0
    let longest = 0
    const up = (y - 1) * width
    const mid = y * width
    const down = (y + 1) * width
    for (let x = 0; x < width; x++) {
      if (binary[mid + x] || binary[up + x] || binary[down + x]) {
        run += 1
        gap = 0
      } else if (gap < 4) {
        gap += 1
        run += 1
      } else {
        if (run > longest) longest = run
        run = 0
        gap = 0
      }
    }
    if (run > longest) longest = run
    score[y] = longest
  }
  const peaks: number[] = []
  for (let y = 1; y < height - 1; y++) {
    if (score[y] < Math.max(64, width * 0.055)) continue
    if (score[y] >= score[y - 1] && score[y] >= score[y + 1]) peaks.push(y)
  }
  const merged: number[] = []
  let cluster: number[] = []
  const flush = () => {
    if (cluster.length === 0) return
    let best = cluster[0]
    for (const y of cluster) if (score[y] > score[best]) best = y
    merged.push(best)
    cluster = []
  }
  for (const y of peaks) {
    if (cluster.length > 0 && y - cluster[cluster.length - 1] > 3) flush()
    cluster.push(y)
  }
  flush()
  return merged
}

function groupStaves(lines: number[]): { lines: number[]; spacing: number }[] {
  if (lines.length < 5) return []
  const gaps: number[] = []
  for (let i = 1; i < lines.length; i++) gaps.push(lines[i] - lines[i - 1])
  const sorted = [...gaps].sort((a, b) => a - b)
  const spacing = sorted[Math.min(sorted.length - 1, 3)] || sorted[0] || 10
  const groups: number[][] = [[lines[0]]]
  for (let i = 1; i < lines.length; i++) {
    if (lines[i] - lines[i - 1] < spacing * 1.75) groups[groups.length - 1].push(lines[i])
    else groups.push([lines[i]])
  }
  return groups
    .filter((group) => group.length >= 5)
    .map((group) => {
      const use = group.length > 5 ? group.slice(0, 5) : group
      const span = use[use.length - 1] - use[0]
      return { lines: use, spacing: span / (use.length - 1) }
    })
}

function eraseStaff(binary: Uint8Array, width: number, height: number, lines: number[]): Uint8Array {
  const out = binary.slice()
  for (const line of lines) {
    for (let y = line - 2; y <= line + 2; y++) {
      if (y < 0 || y >= height) continue
      for (let x = 0; x < width; x++) {
        if (!out[y * width + x]) continue
        let vertical = false
        for (let d = 2; d <= 4; d++) {
          if (y - d >= 0 && binary[(y - d) * width + x]) vertical = true
          if (y + d < height && binary[(y + d) * width + x]) vertical = true
        }
        if (!vertical) out[y * width + x] = 0
      }
    }
  }
  return out
}

export function recognizeScore(raster: Raster): OmrResult {
  const warnings = [
    'Pitch comes from where the notehead sits on the staff. Duration is guessed from whether the head is filled and whether a beam is nearby, so flags and tuplets are often wrong.',
    'A staff alone is read as treble. A second staff close under it is read as bass. Chords, slurs, lyrics, and dense tuplets are often missed or extra. Correct the overlay before you trust playback.',
  ]
  const { image, angle } = deskew(raster)
  let threshold = otsu(image.gray)
  if (threshold < 40 || threshold > 220) threshold = 80
  const binary = toBinary(image.gray, threshold)
  const lines = staffLines(binary, image.width, image.height)
  const grouped = groupStaves(lines)
  if (grouped.length === 0) {
    return { notes: [], staves: [], angle, image, warnings: ['No five-line staff was found.'] }
  }
  const allLines = grouped.flatMap((group) => group.lines)
  const cleared = eraseStaff(binary, image.width, image.height, allLines)
  const staves: OmrStaff[] = grouped.map((group, index) => ({
    index,
    top: group.lines[0],
    spacing: group.spacing,
    clef: 'treble' as Clef,
    left: 0,
    right: image.width,
    system: 0,
    fifths: 0,
    beats: 4,
    beatType: 4,
  }))
  const systemOf = staffSystems(staves)
  for (let i = 0; i < staves.length; i++) {
    const mates = systemOf.filter((system) => system === systemOf[i]).length
    const first = systemOf.findIndex((system) => system === systemOf[i])
    staves[i].system = systemOf[i]
    staves[i].clef = mates >= 2 && i !== first ? 'bass' : 'treble'
  }
  const read = readSymbols(cleared, image.width, image.height, staves)
  return { notes: read.notes, staves: read.staves, angle, image, warnings }
}

function staffSystems(staves: OmrStaff[]): number[] {
  const system = staves.map(() => 0)
  let current = 0
  for (let i = 1; i < staves.length; i++) {
    const prev = staves[i - 1]
    const gap = staves[i].top - (prev.top + prev.spacing * 4)
    if (gap > prev.spacing * 9) current += 1
    system[i] = current
  }
  return system
}

export function rasterFromRgba(width: number, height: number, data: ArrayLike<number>): Raster {
  const gray = new Uint8Array(width * height)
  for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
    const light = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]
    gray[i] = Math.round(255 - light)
  }
  return { width, height, gray }
}

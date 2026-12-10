import { spell, type Clef, type OmrNote, type OmrStaff } from './omr'

type Blob = { minX: number; minY: number; maxX: number; maxY: number; area: number }
type Beam = { y: number; x0: number; x1: number }

const SHARP_ORDER = 'FCGDAEB'
const FLAT_ORDER = 'BEADGCF'

function keyAlter(fifths: number, letter: string): -1 | 0 | 1 {
  const count = Math.min(7, Math.abs(fifths))
  const order = fifths >= 0 ? SHARP_ORDER : FLAT_ORDER
  for (let i = 0; i < count; i++) if (order[i] === letter) return fifths >= 0 ? 1 : -1
  return 0
}

export function retouch(notes: OmrNote[], staves: OmrStaff[]): OmrNote[] {
  const groups = new Map<number, OmrNote[]>()
  for (const note of notes) {
    const list = groups.get(note.staffIndex) ?? []
    list.push(note)
    groups.set(note.staffIndex, list)
  }
  const next: OmrNote[] = []
  groups.forEach((list, staffIndex) => {
    const staff = staves.find((item) => item.index === staffIndex)
    const fifths = staff?.fifths ?? 0
    const clef: Clef = staff?.clef ?? list[0].clef
    const sorted = list.slice().sort((a, b) => a.x - b.x)
    let measure = -1
    const carry = new Map<string, -1 | 0 | 1>()
    for (const note of sorted) {
      const bar = note.measure ?? 0
      if (bar !== measure) {
        measure = bar
        carry.clear()
      }
      if (note.kind === 'rest') {
        next.push({ ...note, clef, accidental: 0, midi: 0 })
        continue
      }
      const bare = spell(clef, note.stepFromTop, 0)
      const printed = note.printedAccidental === undefined ? null : note.printedAccidental
      let alter: -1 | 0 | 1 = keyAlter(fifths, bare.step)
      if (bar !== 0 && carry.has(bare.step)) alter = carry.get(bare.step) as -1 | 0 | 1
      if (printed !== null) {
        alter = printed
        if (bar !== 0) carry.set(bare.step, printed)
      }
      const spelled = spell(clef, note.stepFromTop, alter)
      next.push({ ...note, clef, accidental: alter, printedAccidental: printed, midi: spelled.midi })
    }
  })
  next.sort((a, b) => a.system - b.system || a.x - b.x || a.staffIndex - b.staffIndex || a.y - b.y)
  return next
}

function blobs(binary: Uint8Array, width: number, height: number): Blob[] {
  const seen = new Uint8Array(binary.length)
  const found: Blob[] = []
  const stack: number[] = []
  for (let start = 0; start < binary.length; start++) {
    if (!binary[start] || seen[start]) continue
    let minX = width
    let minY = height
    let maxX = 0
    let maxY = 0
    let area = 0
    stack.push(start)
    seen[start] = 1
    while (stack.length) {
      const idx = stack.pop() as number
      const x = idx % width
      const y = (idx / width) | 0
      area += 1
      if (x < minX) minX = x
      if (y < minY) minY = y
      if (x > maxX) maxX = x
      if (y > maxY) maxY = y
      const neighbors = [idx - 1, idx + 1, idx - width, idx + width]
      for (const next of neighbors) {
        if (next < 0 || next >= binary.length || seen[next] || !binary[next]) continue
        const nx = next % width
        if (Math.abs(nx - x) > 1) continue
        seen[next] = 1
        stack.push(next)
      }
    }
    if (area >= 6) found.push({ minX, minY, maxX, maxY, area })
  }
  return found
}

function peelBeams(binary: Uint8Array, width: number, height: number, staves: OmrStaff[]): { image: Uint8Array; beams: Beam[] } {
  const image = binary.slice()
  const beams: Beam[] = []
  for (const staff of staves) {
    const spacing = staff.spacing
    const y0 = Math.max(1, Math.round(staff.top - spacing * 3.2))
    const y1 = Math.min(height - 2, Math.round(staff.top + spacing * 7))
    const minRun = Math.max(18, spacing * 2.4)
    for (let y = y0; y <= y1; y++) {
      let onLine = false
      for (let line = 0; line < 5; line++) if (Math.abs(y - (staff.top + line * spacing)) < 2.4) onLine = true
      if (onLine) continue
      let run = 0
      let start = 0
      const flush = (end: number) => {
        if (run < minRun) return
        beams.push({ y, x0: start, x1: end })
        for (let x = start; x < end; x++) image[y * width + x] = 0
      }
      for (let x = 0; x < width; x++) {
        if (image[y * width + x]) {
          if (run === 0) start = x
          run += 1
        } else {
          flush(x)
          run = 0
        }
      }
      flush(width)
    }
  }
  return { image, beams }
}

function columnInk(binary: Uint8Array, width: number, height: number, x: number, y0: number, y1: number): number {
  let count = 0
  const from = Math.max(0, Math.min(y0, y1))
  const to = Math.min(height - 1, Math.max(y0, y1))
  for (let y = from; y <= to; y++) {
    for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx
      if (xx >= 0 && xx < width && binary[y * width + xx]) count += 1
    }
  }
  return count
}

function xSplits(binary: Uint8Array, width: number, blob: Blob, spacing: number): Blob[] {
  const bw = blob.maxX - blob.minX + 1
  if (bw < spacing * 1.65) return [blob]
  let bestY = blob.minY
  let best = 0
  for (let y = blob.minY; y <= blob.maxY; y++) {
    let count = 0
    for (let x = blob.minX; x <= blob.maxX; x++) if (binary[y * width + x]) count += 1
    const above = y > 0 ? binary[(y - 1) * width + Math.round((blob.minX + blob.maxX) / 2)] : 0
    const below = y + 1 < binary.length / width ? binary[(y + 1) * width + Math.round((blob.minX + blob.maxX) / 2)] : 0
    if (!above && !below) continue
    if (count > best) {
      best = count
      bestY = y
    }
  }
  if (best === 0) return [blob]
  const y0 = Math.max(0, Math.round(bestY - spacing * 0.4))
  const y1 = Math.min(binary.length / width - 1, Math.round(bestY + spacing * 0.4))
  const bands: { x0: number; x1: number }[] = []
  let run = 0
  let start = blob.minX
  const flush = (end: number) => {
    if (run > spacing * 0.28) bands.push({ x0: start, x1: end })
  }
  for (let x = blob.minX; x <= blob.maxX; x++) {
    let ink = 0
    for (let y = y0; y <= y1; y++) if (binary[y * width + x]) ink += 1
    if (ink >= 2) {
      if (run === 0) start = x
      run += 1
    } else {
      flush(x - 1)
      run = 0
    }
  }
  flush(blob.maxX)
  if (bands.length < 2) return [blob]
  return bands.map((band) => ({ ...blob, minX: band.x0, maxX: band.x1 }))
}

function headClusters(binary: Uint8Array, width: number, blob: Blob, spacing: number, staffTop: number): { y: number; open: boolean }[] {
  let widest = 0
  const counts: number[] = []
  for (let y = blob.minY; y <= blob.maxY; y++) {
    let count = 0
    for (let x = blob.minX; x <= blob.maxX; x++) if (binary[y * width + x]) count += 1
    counts.push(count)
    if (count > widest) widest = count
  }
  const bw = blob.maxX - blob.minX + 1
  const onLine = (y: number) => {
    const nearest = Math.round((y - staffTop) / spacing)
    if (nearest < -2 || nearest > 6) return false
    return Math.abs(y - (staffTop + nearest * spacing)) <= 1.25
  }
  const plain: number[] = []
  const rows: number[] = []
  const loose: number[] = []
  counts.forEach((count, index) => {
    const y = blob.minY + index
    if (count > widest * 0.45 && count > spacing * 0.35) plain.push(y)
    if (count > widest * 0.2 && count > Math.max(2, spacing * 0.18)) loose.push(y)
  })
  const span = plain.length > 1 ? plain[plain.length - 1] - plain[0] : 0
  const stack = bw >= spacing * 0.9 && bw < spacing * 2.3 && span > spacing * 2.55
  for (const y of plain) {
    if (stack && onLine(y)) continue
    rows.push(y)
  }
  if (rows.length === 0) rows.push(Math.round((blob.minY + blob.maxY) / 2))
  const clusters: number[][] = [[rows[0]]]
  for (let i = 1; i < rows.length; i++) {
    const gap = rows[i] - rows[i - 1]
    const bridged = stack && gap > 1 && onLine((rows[i] + rows[i - 1]) / 2)
    if (bridged || gap > Math.max(2, spacing * 0.34)) clusters.push([rows[i]])
    else clusters[clusters.length - 1].push(rows[i])
  }
  const minThick = stack ? Math.max(4, spacing * 0.48) : Math.max(3, spacing * 0.28)
  const thick = clusters.filter((cluster) => cluster.length >= minThick)
  let chosen = thick.length ? thick : clusters.slice(0, 1)
  const merged: number[][] = []
  for (const cluster of chosen) {
    const center = (cluster[0] + cluster[cluster.length - 1]) / 2
    const prev = merged[merged.length - 1]
    const prevCenter = prev ? (prev[0] + prev[prev.length - 1]) / 2 : -999
    if (stack && prev && center - prevCenter < spacing * 0.62) prev.push(...cluster)
    else merged.push(cluster.slice())
  }
  if (stack && merged.length < 3) {
    chosen = []
    const single: number[][] = [[plain[0] ?? rows[0]]]
    for (let i = 1; i < plain.length; i++) {
      const gap = plain[i] - plain[i - 1]
      if (gap > Math.max(2, spacing * 0.34)) single.push([plain[i]])
      else single[single.length - 1].push(plain[i])
    }
    const singleThick = single.filter((cluster) => cluster.length >= Math.max(3, spacing * 0.28))
    chosen = singleThick.length ? singleThick : single.slice(0, 1)
    merged.length = 0
    merged.push(...chosen)
  }
  return merged.map((cluster) => {
    let top = cluster[0]
    let bottom = cluster[cluster.length - 1]
    const x = Math.round((blob.minX + blob.maxX) / 2)
    const narrow = bw < spacing * 2.1
    if (narrow && false) {
      for (const row of loose) {
        if (row < top && top - row <= 3) top = row
        if (row > bottom && row - bottom <= 3) bottom = row
      }
    }
    const y = (top + bottom) / 2
    const center = binary[Math.round(y) * width + Math.min(width - 1, Math.max(0, x))] ?? 0
    return { y, open: center === 0 }
  })
}

function beamLayers(beams: Beam[], x: number, y: number, spacing: number): number {
  const count = (center: number) => {
    const hits = beams.filter((beam) => x >= beam.x0 - 4 && x <= beam.x1 + 4 && Math.abs(beam.y - center) < spacing * 1.15)
    const ys = hits.map((beam) => beam.y).sort((a, b) => a - b)
    let layers = 0
    let last = -99
    for (const value of ys) {
      if (value - last > 2) layers += 1
      last = value
    }
    return layers
  }
  return Math.max(count(y - spacing * 1.15), count(y + spacing * 1.15))
}

function sideBeams(binary: Uint8Array, width: number, height: number, x: number, y: number, spacing: number): number {
  let best = 0
  const windows = [
    [x - spacing * 2.1, x - spacing * 0.65],
    [x + spacing * 0.65, x + spacing * 2.1],
  ]
  for (const window of windows) {
    const rows: number[] = []
    const y0 = Math.round(y - spacing * 2.5)
    const y1 = Math.round(y + spacing * 2.5)
    for (let yy = y0; yy <= y1; yy++) {
      if (yy < 0 || yy >= height) continue
      let ink = 0
      const from = Math.max(0, Math.round(Math.min(window[0], window[1])))
      const to = Math.min(width - 1, Math.round(Math.max(window[0], window[1])))
      for (let xx = from; xx <= to; xx++) if (binary[yy * width + xx]) ink += 1
      if (ink > (to - from) * 0.42) rows.push(yy)
    }
    let layers = 0
    let last = -99
    for (const row of rows) {
      if (row - last > 3) layers += 1
      last = row
    }
    if (layers > best) best = layers
  }
  return Math.min(2, best)
}

function flagLayers(binary: Uint8Array, width: number, height: number, x: number, y: number, spacing: number, up: boolean): number {
  const x0 = Math.max(0, Math.round(up ? x + 2 : x - spacing * 1.15))
  const x1 = Math.min(width - 1, Math.round(up ? x + spacing * 1.15 : x - 2))
  const y0 = Math.max(0, Math.round(up ? y - spacing * 2.8 : y + spacing * 0.2))
  const y1 = Math.min(height - 1, Math.round(up ? y - spacing * 0.15 : y + spacing * 2.8))
  const rows: number[] = []
  for (let yy = Math.min(y0, y1); yy <= Math.max(y0, y1); yy++) {
    let ink = 0
    for (let xx = Math.min(x0, x1); xx <= Math.max(x0, x1); xx++) if (binary[yy * width + xx]) ink += 1
    if (ink >= 2) rows.push(yy)
  }
  if (rows.length < 3) return 0
  let groups = 1
  for (let i = 1; i < rows.length; i++) if (rows[i] - rows[i - 1] > spacing * 0.45) groups += 1
  return Math.min(2, groups)
}

function hasDot(binary: Uint8Array, width: number, height: number, x: number, y: number, spacing: number): boolean {
  const x0 = Math.round(x + spacing * 0.35)
  const x1 = Math.round(x + spacing * 1.25)
  const y0 = Math.round(y - spacing * 0.4)
  const y1 = Math.round(y + spacing * 0.4)
  let minX = width
  let maxX = 0
  let minY = height
  let maxY = 0
  let ink = 0
  for (let yy = Math.max(0, y0); yy <= Math.min(height - 1, y1); yy++) {
    for (let xx = Math.max(0, x0); xx <= Math.min(width - 1, x1); xx++) {
      if (!binary[yy * width + xx]) continue
      ink += 1
      if (xx < minX) minX = xx
      if (xx > maxX) maxX = xx
      if (yy < minY) minY = yy
      if (yy > maxY) maxY = yy
    }
  }
  if (ink < 3) return false
  return maxX - minX < spacing * 0.5 && maxY - minY < spacing * 0.5
}

function bowlCenter(binary: Uint8Array, width: number, blob: Blob): number {
  let best = 0
  let yAt = (blob.minY + blob.maxY) / 2
  for (let y = blob.minY; y <= blob.maxY; y++) {
    let minX = blob.maxX
    let maxX = blob.minX
    for (let x = blob.minX; x <= blob.maxX; x++) {
      if (!binary[y * width + x]) continue
      if (x < minX) minX = x
      if (x > maxX) maxX = x
    }
    const span = maxX >= minX ? maxX - minX + 1 : 0
    if (span > best) {
      best = span
      yAt = y
    }
  }
  return yAt
}

function rowSpan(binary: Uint8Array, width: number, blob: Blob, y0: number, y1: number): { span: number; center: number; ink: number } {
  let minX = blob.maxX
  let maxX = blob.minX
  let ink = 0
  let moment = 0
  const from = Math.max(blob.minY, Math.round(Math.min(y0, y1)))
  const to = Math.min(blob.maxY, Math.round(Math.max(y0, y1)))
  for (let y = from; y <= to; y++) {
    for (let x = blob.minX; x <= blob.maxX; x++) {
      if (!binary[y * width + x]) continue
      ink += 1
      moment += x
      if (x < minX) minX = x
      if (x > maxX) maxX = x
    }
  }
  if (ink === 0) return { span: 0, center: (blob.minX + blob.maxX) / 2, ink: 0 }
  return { span: maxX - minX + 1, center: moment / ink, ink }
}

/** A flat is one stem with a bowl. A sharp is two full-height stems and two crossbars. A natural is two verticals that do not share the same rows. */
function glyphKind(binary: Uint8Array, width: number, blob: Blob): 'sharp' | 'flat' | 'natural' | 'other' {
  const bw = blob.maxX - blob.minX + 1
  const bh = blob.maxY - blob.minY + 1
  if (bh < bw * 0.85 || bw < 2 || bh < 6) return 'other'
  const top = rowSpan(binary, width, blob, blob.minY, blob.minY + Math.max(3, bh * 0.12))
  const mid = rowSpan(binary, width, blob, blob.minY + bh * 0.28, blob.minY + bh * 0.72)
  const bottom = rowSpan(binary, width, blob, blob.maxY - bh * 0.22, blob.maxY)
  let full = 0
  const fullXs: number[] = []
  for (let x = blob.minX; x <= blob.maxX; x++) {
    let topInk = false
    let bottomInk = false
    const topLimit = blob.minY + bh * 0.24
    const bottomLimit = blob.maxY - bh * 0.24
    for (let y = blob.minY; y <= blob.maxY; y++) {
      if (!binary[y * width + x]) continue
      if (y <= topLimit) topInk = true
      if (y >= bottomLimit) bottomInk = true
    }
    if (topInk && bottomInk) {
      full += 1
      fullXs.push(x)
    }
  }
  let clusters = 0
  let last = -99
  for (const x of fullXs) {
    if (x - last > 1) clusters += 1
    last = x
  }
  let crossbars = 0
  for (let y = blob.minY + 1; y < blob.maxY; y++) {
    let run = 0
    let best = 0
    for (let x = blob.minX; x <= blob.maxX; x++) {
      if (binary[y * width + x]) {
        run += 1
        if (run > best) best = run
      } else run = 0
    }
    if (best > bw * 0.62) crossbars += 1
  }
  const stemXs: number[] = []
  for (let x = blob.minX; x <= blob.maxX; x++) {
    let run = 0
    let best = 0
    for (let y = blob.minY; y <= blob.maxY; y++) {
      if (binary[y * width + x]) {
        run += 1
        if (run > best) best = run
      } else run = 0
    }
    if (best > bh * 0.7) stemXs.push(x)
  }
  let stemClusters = 0
  let lastStem = -99
  for (const x of stemXs) {
    if (x - lastStem > 1) stemClusters += 1
    lastStem = x
  }
  const narrowTop = top.span <= Math.max(2, bw * 0.4)
  const wideBody = Math.max(mid.span, bottom.span) >= bw * 0.65
  const bowl = narrowTop && wideBody && clusters <= 1 && full > 0 && full < bw * 0.55
  if (bowl) return 'flat'
  const opposed = Math.abs(top.center - bottom.center) > bw * 0.28 && top.ink > 0 && bottom.ink > 0
  if (opposed && clusters < 2 && !bowl && crossbars >= 2 && top.span < bw * 0.75 && bottom.span < bw * 0.75) return 'natural'
  if (stemClusters >= 2 && crossbars >= 2 && top.span > bw * 0.45) return 'sharp'
  if (bowl && bh > bw * 1.2) return 'flat'
  return 'other'
}

function findBarlines(binary: Uint8Array, width: number, _height: number, staff: OmrStaff): number[] {
  const top = Math.round(staff.top)
  const bottom = Math.round(staff.top + staff.spacing * 4)
  const span = Math.max(1, bottom - top)
  const cols: number[] = []
  for (let x = 1; x < width - 1; x++) {
    let ink = 0
    for (let y = top; y <= bottom; y++) if (binary[y * width + x]) ink += 1
    if (ink >= span * 0.7) cols.push(x)
  }
  const groups: number[][] = []
  for (const x of cols) {
    const last = groups[groups.length - 1]
    if (last && x - last[last.length - 1] <= 3) last.push(x)
    else groups.push([x])
  }
  return groups
    .filter((group) => group.length <= 5)
    .map((group) => group[Math.floor(group.length / 2)])
    .filter((x) => !besideNotehead(binary, width, x, staff))
    .filter((x, index, all) => index === 0 || x - all[index - 1] > staff.spacing * 0.8)
}

function besideNotehead(binary: Uint8Array, width: number, x: number, staff: OmrStaff): boolean {
  const top = Math.round(staff.top)
  const bottom = Math.round(staff.top + staff.spacing * 4)
  const reach = Math.max(4, Math.round(staff.spacing * 0.9))
  for (const side of [-1, 1]) {
    let wide = 0
    for (let y = top; y <= bottom; y++) {
      let run = 0
      for (let dx = 2; dx <= reach; dx++) {
        const xx = x + side * dx
        if (xx < 0 || xx >= width || !binary[y * width + xx]) break
        run += 1
      }
      if (run > staff.spacing * 0.38) wide += 1
    }
    if (wide > staff.spacing * 0.32) return true
  }
  return false
}

const TREBLE_SHARPS = [0, 3, -1, 2, 5, 1, 4]
const TREBLE_FLATS = [4, 1, 5, 2, 6, 3, 7]
const BASS_SHARPS = [2, 5, 1, 4, 7, 3, 6]
const BASS_FLATS = [6, 3, 7, 4, 8, 5, 8]

function clefBox(parts: Blob[], staff: OmrStaff): { minX: number; maxX: number; minY: number; maxY: number } | null {
  const bottom = staff.top + staff.spacing * 4
  const hits = parts.filter((blob) => {
    const bw = blob.maxX - blob.minX + 1
    const bh = blob.maxY - blob.minY + 1
    const above = blob.minY < staff.top - staff.spacing * 0.3
    const below = blob.maxY > bottom + staff.spacing * 0.2
    const treble = above && below && bh > staff.spacing * 3.3 && bw < staff.spacing * 4.2 && bw > staff.spacing * 0.35
    const bass = bh > staff.spacing * 2.4 && bh < staff.spacing * 4.6 && bw > staff.spacing * 1.45 && bw < staff.spacing * 3 && blob.minY < staff.top + staff.spacing * 2.5 && blob.maxY > staff.top + staff.spacing * 1.5
    return treble || bass
  })
  if (hits.length === 0) return null
  hits.sort((a, b) => a.minX - b.minX)
  let minX = hits[0].minX
  let maxX = hits[0].maxX
  let minY = hits[0].minY
  let maxY = hits[0].maxY
  for (const blob of hits) {
    if (blob.minX <= maxX + staff.spacing * 1.1) {
      minX = Math.min(minX, blob.minX)
      maxX = Math.max(maxX, blob.maxX)
      minY = Math.min(minY, blob.minY)
      maxY = Math.max(maxY, blob.maxY)
    }
  }
  return { minX, maxX, minY, maxY }
}

function countSignature(glyphs: { kind: string; y: number }[], steps: number[], staff: OmrStaff, tolerance: number): number {
  let matched = 0
  for (const glyph of glyphs) {
    if (matched >= steps.length) break
    const step = (glyph.y - staff.top) / (staff.spacing / 2)
    if (Math.abs(step - steps[matched]) <= tolerance) matched += 1
    else break
  }
  return matched
}

function keySignature(
  binary: Uint8Array,
  width: number,
  parts: Blob[],
  staff: OmrStaff,
  clef: { minX: number; maxX: number } | null,
  _firstNoteX: number,
): { fifths: number; windowBlobs: Blob[] } {
  const left = (clef ? clef.maxX : 0) + Math.max(1, staff.spacing * 0.15)
  const right = left + staff.spacing * 11
  const windowBlobs: Blob[] = []
  const glyphs: { kind: 'sharp' | 'flat'; x: number; y: number; blob: Blob }[] = []
  for (const blob of parts) {
    const cx = (blob.minX + blob.maxX) / 2
    const cy = (blob.minY + blob.maxY) / 2
    if (blob.maxY < staff.top - staff.spacing * 1.2 || blob.minY > staff.top + staff.spacing * 5) continue
    if (cx <= left || cx >= right) continue
    windowBlobs.push(blob)
    const bw = blob.maxX - blob.minX + 1
    const bh = blob.maxY - blob.minY + 1
    if (bh < staff.spacing * 1.05 || bh > staff.spacing * 5.2 || bw > staff.spacing * 2.4 || bw < 2) continue
    const stacked = parts.some((other) => {
      if (other === blob) return false
      const ox = (other.minX + other.maxX) / 2
      const oy = (other.minY + other.maxY) / 2
      const oh = other.maxY - other.minY + 1
      return Math.abs(ox - cx) < staff.spacing * 0.55 && Math.abs(oy - cy) > staff.spacing * 0.7 && oh > staff.spacing * 0.7
    })
    const kind = glyphKind(binary, width, blob)
    if (stacked && kind !== 'flat') continue
    if (kind === 'sharp' || kind === 'flat') glyphs.push({ kind, x: cx, y: kind === 'flat' ? bowlCenter(binary, width, blob) : cy, blob })
  }
  glyphs.sort((a, b) => a.x - b.x)
  const flatsOnly = glyphs.filter((glyph) => glyph.kind === 'flat')
  const keptGlyphs = glyphs.filter(
    (glyph) => glyph.kind === 'flat' || !flatsOnly.some((flat) => Math.abs(flat.x - glyph.x) < staff.spacing * 0.7),
  )
  const run: typeof glyphs = []
  for (const glyph of keptGlyphs) {
    const prev = run[run.length - 1]
    if (prev && glyph.x - prev.x > staff.spacing * 4.2) break
    if (prev && glyph.kind !== prev.kind) break
    run.push(glyph)
  }
  const sharpSteps = staff.clef === 'bass' ? BASS_SHARPS : TREBLE_SHARPS
  const flatSteps = staff.clef === 'bass' ? BASS_FLATS : TREBLE_FLATS
  const sharps = countSignature(run.filter((glyph) => glyph.kind === 'sharp'), sharpSteps, staff, 0.9)
  const flats = countSignature(run.filter((glyph) => glyph.kind === 'flat'), flatSteps, staff, 1.5)
  const fifths = sharps > flats ? sharps : flats > sharps ? -flats : 0
  return { fifths, windowBlobs }
}

function nearestStaff(staves: OmrStaff[], y: number): OmrStaff {
  let staff = staves[0]
  let best = Infinity
  for (const candidate of staves) {
    const dist = Math.abs(y - (candidate.top + candidate.spacing * 2))
    if (dist < best) {
      best = dist
      staff = candidate
    }
  }
  return staff
}

function readDigit(binary: Uint8Array, width: number, blob: Blob): number | null {
  const bw = blob.maxX - blob.minX + 1
  const bh = blob.maxY - blob.minY + 1
  if (bw < 3 || bh < 5) return null
  const rows = 7
  const cols = 5
  let bits = ''
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x0 = blob.minX + Math.floor((col * bw) / cols)
      const x1 = blob.minX + Math.floor(((col + 1) * bw) / cols)
      const y0 = blob.minY + Math.floor((row * bh) / rows)
      const y1 = blob.minY + Math.floor(((row + 1) * bh) / rows)
      let ink = 0
      let total = 0
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          total += 1
          if (binary[y * width + x]) ink += 1
        }
      }
      bits += total > 0 && ink / total > 0.32 ? '1' : '0'
    }
  }
  const templates: { digit: number; pattern: string }[] = [
    { digit: 2, pattern: '1111000001000100010001000111111' },
    { digit: 3, pattern: '1111000001011100000100001111110' },
    { digit: 4, pattern: '100011000110001111110001000010000' },
    { digit: 6, pattern: '01111100001000011111010001011110' },
    { digit: 8, pattern: '0111010001101110100011000101110' },
  ]
  let best: number | null = null
  let score = 12
  for (const template of templates) {
    const size = Math.min(bits.length, template.pattern.length)
    let miss = 0
    for (let i = 0; i < size; i++) if (bits[i] !== template.pattern[i]) miss += 1
    miss += Math.abs(bits.length - template.pattern.length)
    if (miss < score) {
      score = miss
      best = template.digit
    }
  }
  return score <= 10 ? best : null
}

export function readSymbols(
  cleared: Uint8Array,
  width: number,
  height: number,
  staves: OmrStaff[],
): { notes: OmrNote[]; staves: OmrStaff[] } {
  const peeled = peelBeams(cleared, width, height, staves)
  const parts = blobs(peeled.image, width, height)
  const notes: OmrNote[] = []
  let id = 0
  const used = new Set<Blob>()
  const consumed = new Set<Blob>()
  const sources: Blob[] = []
  for (const blob of parts) {
    const spacing = nearestStaff(staves, (blob.minY + blob.maxY) / 2).spacing
    const splits = xSplits(peeled.image, width, blob, spacing)
    if (splits.length > 1) {
      consumed.add(blob)
      sources.push(...splits)
    } else sources.push(blob)
  }
  for (const blob of sources) {
    const bw = blob.maxX - blob.minX + 1
    const bh = blob.maxY - blob.minY + 1
    const cyGuess = (blob.minY + blob.maxY) / 2
    const staff = nearestStaff(staves, cyGuess)
    const spacing = staff.spacing
    if (cyGuess > staff.top + spacing * 6 || cyGuess < staff.top - spacing * 2.4) continue
    if (bw < spacing * 0.45 || bw > spacing * 8) continue
    if (bh < spacing * 0.28 || bh > spacing * 6.7) continue
    const heads = headClusters(peeled.image, width, blob, spacing, staff.top)
    if (bh > spacing * 6.2 && (heads.length < 3 || bw >= spacing * 2.3)) continue
    if (heads.length === 0) continue
    const headWide = bw <= spacing * 2.8 || heads.length > 1
    if (!headWide && bh < spacing) continue
    if (bw > spacing * 3.2 && heads.length === 1 && bh < spacing * 1.2) continue
    const x = (blob.minX + blob.maxX) / 2
    const stemX = blob.maxX - 1
    const stemUp = columnInk(cleared, width, height, stemX, Math.round(heads[0].y - spacing * 2.3), Math.round(heads[0].y)) 
    const stemDown = columnInk(cleared, width, height, blob.minX + 1, Math.round(heads[heads.length - 1].y), Math.round(heads[heads.length - 1].y + spacing * 2.3))
    const up = stemUp >= stemDown
    const stemmed = stemUp > spacing * 0.7 || stemDown > spacing * 0.7
    const anchorY = up ? Math.min(...heads.map((head) => head.y)) : Math.max(...heads.map((head) => head.y))
    const layers = Math.max(
      beamLayers(peeled.beams, x, anchorY, spacing),
      sideBeams(cleared, width, height, x, anchorY, spacing),
      stemmed ? flagLayers(cleared, width, height, up ? stemX : blob.minX, anchorY, spacing, up) : 0,
    )
    const open = heads.every((head) => head.open)
    let beats = 1
    if (open && !stemmed) beats = 4
    else if (open) beats = 2
    else if (layers >= 2) beats = 0.25
    else if (layers === 1) beats = 0.5
    const dotted = hasDot(cleared, width, height, blob.maxX, anchorY, spacing)
    if (dotted) beats *= 1.5
    let printed: -1 | 0 | 1 | null = null
    let best: Blob | null = null
    let bestDist = spacing * 1.7
    for (const other of parts) {
      if (other === blob) continue
      const ow = other.maxX - other.minX + 1
      const oh = other.maxY - other.minY + 1
      if (other.maxX > blob.minX - 1) continue
      if (blob.minX - other.maxX > spacing * 1.05) continue
      if (oh < spacing * 0.55 || oh > spacing * 3.5 || ow > spacing * 1.35) continue
      const dist = Math.abs((other.minY + other.maxY) / 2 - anchorY) + (blob.minX - other.maxX)
      if (dist < bestDist) {
        bestDist = dist
        best = other
      }
    }
    if (best) {
      const kind = glyphKind(cleared, width, best)
      if (kind === 'sharp') printed = 1
      else if (kind === 'flat') printed = -1
      else if (kind === 'natural') printed = 0
    }
    heads.forEach((head, index) => {
      let stepFromTop = (head.y - staff.top) / (spacing / 2)
      if (stepFromTop > 8.5) {
        const fractional = stepFromTop - Math.floor(stepFromTop)
        if (fractional >= 0.38 && fractional < 0.5) stepFromTop = Math.floor(stepFromTop) + 0.51
      }
      const spelled = spell(staff.clef, stepFromTop, 0)
      notes.push({
        id: `omr-${id++}`,
        staffIndex: staff.index,
        stepFromTop,
        accidental: 0,
        printedAccidental: index === 0 ? printed : null,
        durationBeats: beats,
        x: x + index * 0.01,
        y: head.y,
        midi: spelled.midi,
        clef: staff.clef,
        system: staff.system,
        kind: 'note',
        measure: 0,
      })
    })
    used.add(blob)
  }

  const kept: OmrNote[] = []
  for (const note of notes) {
    const spacing = staves[note.staffIndex]?.spacing ?? 12
    const twin = kept.some(
      (other) =>
        other.staffIndex === note.staffIndex &&
        Math.abs(other.x - note.x) < spacing * 0.42 &&
        Math.abs(other.y - note.y) < spacing * 0.32,
    )
    if (!twin) kept.push(note)
  }

  for (const staff of staves) {
    let staffLeft = width
    const top = Math.max(0, Math.round(staff.top - staff.spacing))
    const bottom = Math.min(height - 1, Math.round(staff.top + staff.spacing * 5))
    for (let y = top; y <= bottom; y++) {
      for (let x = 0; x < width; x++) {
        if (cleared[y * width + x]) {
          if (x < staffLeft) staffLeft = x
          break
        }
      }
    }
    const clef = clefBox(parts, staff)
    const mates = staves.filter((other) => other.system === staff.system).length
    if (clef && mates === 1) {
      const bottom = staff.top + staff.spacing * 4
      const treble = clef.minY < staff.top - staff.spacing * 0.7 && clef.maxY > bottom + staff.spacing * 0.55
      staff.clef = treble ? 'treble' : 'bass'
    }
    for (let i = kept.length - 1; i >= 0; i--) {
      const note = kept[i]
      if (note.staffIndex === staff.index && clef && note.x <= clef.maxX + staff.spacing * 0.15) kept.splice(i, 1)
    }
    const placed = kept.filter((note) => note.staffIndex === staff.index)
    const contentX = placed.length ? Math.min(...placed.map((note) => note.x)) : (clef ? clef.maxX + staff.spacing * 2 : staffLeft)
    const bars = findBarlines(cleared, width, height, staff).filter((x) => x > contentX - staff.spacing * 0.5)
    for (const note of placed) note.measure = 1 + bars.filter((x) => x < note.x - 2).length
    const signature = keySignature(cleared, width, parts, staff, clef, contentX)
    staff.fifths = signature.fifths
    const preamble = signature.windowBlobs
    const stacked: Blob[][] = []
    for (const blob of preamble) {
      const cx = (blob.minX + blob.maxX) / 2
      const home = stacked.find((group) => Math.abs((group[0].minX + group[0].maxX) / 2 - cx) < staff.spacing * 0.7)
      if (home) home.push(blob)
      else stacked.push([blob])
    }
    const pair = stacked.find((group) => group.length >= 2)
    if (pair && pair.length >= 2) {
      const ordered = pair.slice().sort((a, b) => a.minY - b.minY)
      const top = readDigit(cleared, width, ordered[0])
      const bottom = readDigit(cleared, width, ordered[ordered.length - 1])
      if (top && bottom) {
        staff.beats = top
        staff.beatType = bottom
      }
    }
    for (const blob of parts) {
      if (used.has(blob) || consumed.has(blob)) continue
      const bw = blob.maxX - blob.minX + 1
      const bh = blob.maxY - blob.minY + 1
      const cx = (blob.minX + blob.maxX) / 2
      const cy = (blob.minY + blob.maxY) / 2
      if (nearestStaff(staves, cy).index !== staff.index) continue
      if (cx < contentX - staff.spacing * 0.2) continue
      if (cy < staff.top + staff.spacing * 0.4 || cy > staff.top + staff.spacing * 3.6) continue
      const quarter = bh > staff.spacing * 1.15 && bh < staff.spacing * 3.1 && bw > staff.spacing * 0.35 && bw < staff.spacing * 1.45
      const block = bh < staff.spacing * 0.7 && bw > staff.spacing * 0.7 && bw < staff.spacing * 1.8
      if (!quarter && !block) continue
      let beats = 1
      if (block) beats = cy < staff.top + staff.spacing * 1.6 ? 4 : 2
      kept.push({
        id: `omr-${id++}`,
        staffIndex: staff.index,
        stepFromTop: (cy - staff.top) / (staff.spacing / 2),
        accidental: 0,
        printedAccidental: null,
        durationBeats: beats,
        x: cx,
        y: cy,
        midi: 0,
        clef: staff.clef,
        system: staff.system,
        kind: 'rest',
        measure: 1 + bars.filter((bar) => bar < cx - 2).length,
      })
      used.add(blob)
    }
  }

  const voiced = retouch(kept, staves)
  repairBars(voiced, staves)
  voiced.sort((a, b) => a.system - b.system || (a.measure ?? 0) - (b.measure ?? 0) || a.x - b.x || a.staffIndex - b.staffIndex || a.y - b.y)
  return { notes: voiced, staves }
}

function repairBars(notes: OmrNote[], staves: OmrStaff[]) {
  for (const staff of staves) {
    const expected = ((staff.beats ?? 4) * 4) / (staff.beatType ?? 4)
    const mine = notes.filter((note) => note.staffIndex === staff.index)
    const measures = new Map<number, OmrNote[]>()
    for (const note of mine) {
      const key = note.measure ?? 0
      const list = measures.get(key) ?? []
      list.push(note)
      measures.set(key, list)
    }
    measures.forEach((list) => {
      if ((list[0]?.measure ?? 0) === 0) return
      const slots: OmrNote[][] = []
      const sorted = list.slice().sort((a, b) => a.x - b.x)
      for (const note of sorted) {
        const last = slots[slots.length - 1]
        if (last && Math.abs(last[0].x - note.x) < staff.spacing * 0.7) last.push(note)
        else slots.push([note])
      }
      const sum = () => slots.reduce((total, slot) => total + slot[0].durationBeats, 0)
      let guard = 0
      while (sum() > expected + 0.2 && guard < 6) {
        guard += 1
        const eighths = slots.filter((slot) => Math.abs(slot[0].durationBeats - 0.5) < 0.05 && slotGap(slot, slots, staff.spacing) < staff.spacing * 2.2)
        const excess = sum() - expected
        if (eighths.length >= 2 && Math.abs(eighths.length * 0.25 - excess) < 0.2) {
          for (const slot of eighths) for (const note of slot) note.durationBeats = 0.25
          break
        }
        const quarters = slots.filter((slot) => Math.abs(slot[0].durationBeats - 1) < 0.05 && slotGap(slot, slots, staff.spacing) < staff.spacing * 1.8)
        if (quarters.length >= 2 && Math.abs(quarters.length * 0.5 - excess) < 0.2) {
          for (const slot of quarters) for (const note of slot) note.durationBeats = 0.5
          break
        }
        break
      }
    })
  }
}

function slotGap(slot: OmrNote[], slots: OmrNote[][], spacing: number): number {
  const index = slots.indexOf(slot)
  const prev = slots[index - 1]
  const next = slots[index + 1]
  let gap = spacing * 4
  if (prev) gap = Math.min(gap, Math.abs(slot[0].x - prev[0].x))
  if (next) gap = Math.min(gap, Math.abs(next[0].x - slot[0].x))
  return gap
}

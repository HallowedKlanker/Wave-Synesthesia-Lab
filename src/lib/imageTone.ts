import { closestSpectralWavelength, type RGB } from './color'
import { rgbToHsl } from './timbre'
import { frequencyToMidi, frequencyToNearestNote, midiToFrequency } from './notes'

const MAJOR = [0, 2, 4, 5, 7, 9, 11]

export type ImageTone = {
  saturation: number
  faint: boolean
  wavelengthNm: number | null
  frequency: number | null
  volume: number
  noteLabel: string
  cents: number
  reason: string
}

function nearestScaleMidi(midiFloat: number, rootPc: number): number {
  let best = Math.round(midiFloat)
  let bestDist = 99
  const center = Math.round(midiFloat)
  for (let midi = center - 3; midi <= center + 3; midi++) {
    const pc = ((midi % 12) + 12) % 12
    const degree = (pc - rootPc + 12) % 12
    if (!MAJOR.includes(degree)) continue
    const dist = Math.abs(midi - midiFloat)
    if (dist < bestDist) {
      bestDist = dist
      best = midi
    }
  }
  return best
}

/**
 * A screen color is not a spectral line. Saturated hues use the nearest wavelength.
 * Grays, white, and black have no hue worth calling a note, so they stay quiet
 * and, if anything, suggest noise rather than a pitch.
 */
export function colorToTone(rgb: RGB, quantize: boolean, rootPc = 0): ImageTone {
  const { s } = rgbToHsl(rgb)
  if (s < 0.08) {
    return {
      saturation: s,
      faint: true,
      wavelengthNm: null,
      frequency: null,
      volume: 0.04,
      noteLabel: 'no hue',
      cents: 0,
      reason: 'This color is too gray to name a wavelength. Volume drops, and the lab plays soft noise instead of pretending it is a pitch.',
    }
  }
  const match = closestSpectralWavelength(rgb)
  let frequency = 0
  const lightHz = 299792458 / (match.nm * 1e-9)
  const audibleMin = midiToFrequency(60)
  const audibleMax = midiToFrequency(72)
  let hz = lightHz
  while (hz > audibleMax) hz /= 2
  while (hz < audibleMin) hz *= 2
  frequency = hz
  let note = frequencyToNearestNote(frequency)
  if (quantize) {
    const midi = nearestScaleMidi(frequencyToMidi(frequency), rootPc)
    frequency = midiToFrequency(midi)
    note = frequencyToNearestNote(frequency)
  }
  const volume = s < 0.22 ? 0.08 + s : 0.22 + s * 0.25
  return {
    saturation: s,
    faint: false,
    wavelengthNm: match.nm,
    frequency,
    volume: Math.min(0.45, volume),
    noteLabel: note.label,
    cents: note.cents,
    reason: match.faithful
      ? 'Nearest spectral wavelength of this hue, then octave-lowered into the C4 octave.'
      : 'This hue is not a single spectral line (magenta, for instance). The nearest wavelength is an approximation.',
  }
}

export function averageRgb(pixels: RGB[]): RGB {
  if (pixels.length === 0) return { r: 0, g: 0, b: 0 }
  let r = 0
  let g = 0
  let b = 0
  for (const pixel of pixels) {
    r += pixel.r
    g += pixel.g
    b += pixel.b
  }
  const n = pixels.length
  return { r: Math.round(r / n), g: Math.round(g / n), b: Math.round(b / n) }
}

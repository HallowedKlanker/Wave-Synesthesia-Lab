import type { RGB } from './color'
import type { TimedNote } from './colorAggregate'
import { paletteFromNotes, pitchColor } from './colorAggregate'
import { magnitudeSpectrum } from './fft'
import { detectPitch } from './pitch'

export type AnalysisMode = 'voice' | 'bird'

export type FrameFeatures = {
  time: number
  duration: number
  pitchHz: number | null
  centroidHz: number
  /** Share of spectral energy above the brightness cutoff, from 0 to 1. */
  brightness: number
  /** How much energy sits in harmonics versus the fundamental, from 0 to 1. */
  richness: number
  rms: number
  formants: number[]
  bands: number[]
}

export type VoiceSummary = {
  color: RGB
  palette: RGB[]
  pitchHz: number
  brightness: number
  richness: number
  formants: number[]
  notes: TimedNote[]
}

export function spectralCentroid(magnitudes: ArrayLike<number>, binHz: number): number {
  let moment = 0
  let weight = 0
  for (let i = 1; i < magnitudes.length; i++) {
    const mag = magnitudes[i]
    if (mag <= 0) continue
    moment += i * binHz * mag
    weight += mag
  }
  return weight === 0 ? 0 : moment / weight
}

/** Fraction of magnitude above `cutoffHz`. */
export function brightnessRatio(magnitudes: ArrayLike<number>, binHz: number, cutoffHz: number): number {
  let above = 0
  let total = 0
  for (let i = 1; i < magnitudes.length; i++) {
    const mag = magnitudes[i]
    if (mag <= 0) continue
    total += mag
    if (i * binHz >= cutoffHz) above += mag
  }
  return total === 0 ? 0 : above / total
}

/**
 * Energy at the 2nd through 8th harmonics, compared with the fundamental.
 * Returned as ratio / (1 + ratio), so a pure sine is near 0 and a bright stack approaches 1.
 */
export function harmonicRichness(magnitudes: ArrayLike<number>, binHz: number, fundamentalHz: number): number {
  if (!(fundamentalHz > 0) || !(binHz > 0)) return 0
  const band = Math.max(1, Math.round((fundamentalHz * 0.05) / binHz))
  const energyAt = (freq: number) => {
    const center = Math.round(freq / binHz)
    let energy = 0
    for (let i = center - band; i <= center + band; i++) {
      if (i > 0 && i < magnitudes.length) energy += magnitudes[i]
    }
    return energy
  }
  const fundamental = energyAt(fundamentalHz)
  if (fundamental <= 0) return 0
  let harmonics = 0
  const nyquist = (magnitudes.length - 1) * binHz
  for (let k = 2; k <= 8; k++) {
    if (k * fundamentalHz >= nyquist) break
    harmonics += energyAt(k * fundamentalHz)
  }
  const ratio = harmonics / fundamental
  return ratio / (1 + ratio)
}

const FORMANT_BANDS: [number, number][] = [
  [250, 900],
  [900, 2200],
  [2200, 3600],
]

/** Peak frequencies in the three vowel ranges. Missing peaks are omitted. */
export function estimateFormants(magnitudes: ArrayLike<number>, binHz: number): number[] {
  const found: number[] = []
  for (const [low, high] of FORMANT_BANDS) {
    const start = Math.max(1, Math.ceil(low / binHz))
    const end = Math.min(magnitudes.length - 2, Math.floor(high / binHz))
    let bestIndex = -1
    let best = 0
    for (let i = start; i <= end; i++) {
      if (magnitudes[i] >= magnitudes[i - 1] && magnitudes[i] >= magnitudes[i + 1] && magnitudes[i] > best) {
        best = magnitudes[i]
        bestIndex = i
      }
    }
    if (bestIndex > 0 && best > 0) found.push(bestIndex * binHz)
  }
  return found
}

function rmsOf(samples: ArrayLike<number>): number {
  let energy = 0
  for (let i = 0; i < samples.length; i++) energy += samples[i] * samples[i]
  return samples.length === 0 ? 0 : Math.sqrt(energy / samples.length)
}

function logBands(magnitudes: ArrayLike<number>, binHz: number, count: number, minHz: number, maxHz: number): number[] {
  const bands = Array.from({ length: count }, () => 0)
  const logMin = Math.log(minHz)
  const logMax = Math.log(maxHz)
  for (let i = 1; i < magnitudes.length; i++) {
    const freq = i * binHz
    if (freq < minHz || freq > maxHz) continue
    const t = (Math.log(freq) - logMin) / (logMax - logMin)
    const index = Math.min(count - 1, Math.max(0, Math.floor(t * count)))
    bands[index] += magnitudes[i]
  }
  let peak = 0
  for (const value of bands) if (value > peak) peak = value
  if (peak <= 0) return bands
  return bands.map((value) => value / peak)
}

export function analyzeFrames(samples: Float32Array, sampleRate: number, mode: AnalysisMode): FrameFeatures[] {
  const windowSize = 2048
  const hop = mode === 'bird' ? 256 : 1024
  const range = mode === 'bird' ? { minHz: 350, maxHz: 8000 } : { minHz: 70, maxHz: 900 }
  const cutoff = mode === 'bird' ? 2800 : 1500
  const frames: FrameFeatures[] = []
  if (samples.length < windowSize || !(sampleRate > 0)) return frames
  const window = new Float32Array(windowSize)
  for (let start = 0; start + windowSize <= samples.length; start += hop) {
    for (let i = 0; i < windowSize; i++) window[i] = samples[start + i]
    const pitch = detectPitch(window, sampleRate, range)
    const magnitudes = magnitudeSpectrum(window)
    const binHz = sampleRate / windowSize
    const minHz = mode === 'bird' ? 400 : 80
    const maxHz = mode === 'bird' ? 10000 : 5000
    frames.push({
      time: start / sampleRate,
      duration: hop / sampleRate,
      pitchHz: pitch,
      centroidHz: spectralCentroid(magnitudes, binHz),
      brightness: brightnessRatio(magnitudes, binHz, cutoff),
      richness: pitch ? harmonicRichness(magnitudes, binHz, pitch) : 0,
      rms: rmsOf(window),
      formants: mode === 'voice' ? estimateFormants(magnitudes, binHz) : [],
      bands: logBands(magnitudes, binHz, 40, minHz, maxHz),
    })
  }
  return frames
}

export function rgbToHsl(rgb: RGB): { h: number; s: number; l: number } {
  const r = rgb.r / 255
  const g = rgb.g / 255
  const b = rgb.b / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return { h: 0, s: 0, l }
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h = 0
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0)
  else if (max === g) h = (b - r) / d + 2
  else h = (r - g) / d + 4
  return { h: h / 6, s, l }
}

function hueToRgb(p: number, q: number, t: number): number {
  let x = t
  if (x < 0) x += 1
  if (x > 1) x -= 1
  if (x < 1 / 6) return p + (q - p) * 6 * x
  if (x < 1 / 2) return q
  if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6
  return p
}

export function hslToRgb(h: number, s: number, l: number): RGB {
  const hue = ((h % 1) + 1) % 1
  const sat = Math.min(1, Math.max(0, s))
  const light = Math.min(1, Math.max(0, l))
  if (sat === 0) {
    const gray = Math.round(light * 255)
    return { r: gray, g: gray, b: gray }
  }
  const q = light < 0.5 ? light * (1 + sat) : light + sat - light * sat
  const p = 2 * light - q
  const channel = (value: number) => Math.round(Math.min(255, Math.max(0, hueToRgb(p, q, value) * 255)))
  return { r: channel(hue + 1 / 3), g: channel(hue), b: channel(hue - 1 / 3) }
}

export function rgbToHue(rgb: RGB): number {
  return rgbToHsl(rgb).h
}

/**
 * Keep the pitch hue. Harmonic richness raises saturation.
 * Spectral brightness raises lightness.
 */
export function applyTimbre(base: RGB, brightness: number, richness: number): RGB {
  const hsl = rgbToHsl(base)
  const sat = Math.min(1, Math.max(0, hsl.s * (0.25 + 0.75 * Math.min(1, Math.max(0, richness)))))
  const light = Math.min(0.78, Math.max(0.12, 0.22 + 0.5 * Math.min(1, Math.max(0, brightness))))
  return hslToRgb(hsl.h, sat, light)
}

const BAR_SECONDS = 2
const BARS_PER_SECTION = 4

export function framesToTimedNotes(frames: FrameFeatures[], barSeconds = BAR_SECONDS): TimedNote[] {
  const notes: TimedNote[] = []
  for (const frame of frames) {
    if (!frame.pitchHz || frame.rms < 0.01) continue
    const measure = 1 + Math.floor(frame.time / barSeconds)
    const section = `Phrase ${1 + Math.floor(frame.time / (barSeconds * BARS_PER_SECTION))}`
    notes.push({
      frequency: frame.pitchHz,
      start: frame.time,
      duration: frame.duration,
      velocity: Math.min(1, frame.rms * 4),
      measure,
      section,
    })
  }
  return notes
}

function weighted(frames: FrameFeatures[], read: (frame: FrameFeatures) => number): number {
  let weight = 0
  let sum = 0
  for (const frame of frames) {
    if (!frame.pitchHz) continue
    const w = Math.max(0.0001, frame.rms) * frame.duration
    sum += read(frame) * w
    weight += w
  }
  return weight === 0 ? 0 : sum / weight
}

export function summarizeVoice(frames: FrameFeatures[]): VoiceSummary {
  const notes = framesToTimedNotes(frames)
  const pitched = frames.filter((frame) => frame.pitchHz && frame.rms >= 0.01)
  const brightness = weighted(pitched, (frame) => frame.brightness)
  const richness = weighted(pitched, (frame) => frame.richness)
  let pitchHz = 0
  if (notes.length > 0) {
    const bins = new Map<number, number>()
    for (const note of notes) {
      const midi = Math.round(69 + 12 * Math.log2(note.frequency / 440))
      bins.set(midi, (bins.get(midi) ?? 0) + note.duration * note.velocity)
    }
    let bestMidi = 69
    let bestWeight = -1
    for (const [midi, weight] of bins) {
      if (weight > bestWeight) {
        bestWeight = weight
        bestMidi = midi
      }
    }
    pitchHz = 440 * 2 ** ((bestMidi - 69) / 12)
  }
  const base = pitchHz > 0 ? pitchColor(pitchHz) : { r: 120, g: 120, b: 124 }
  const color = applyTimbre(base, brightness, richness)
  const palette = (notes.length > 0 ? paletteFromNotes(notes, 5) : [base]).map((swatch) => applyTimbre(swatch, brightness, richness))
  const formantVotes: number[][] = [[], [], []]
  for (const frame of pitched) {
    frame.formants.forEach((freq, index) => {
      if (index < 3) formantVotes[index].push(freq)
    })
  }
  const formants = formantVotes
    .map((votes) => {
      if (votes.length === 0) return 0
      const sorted = [...votes].sort((a, b) => a - b)
      return sorted[Math.floor(sorted.length / 2)]
    })
    .filter((freq) => freq > 0)
  return { color, palette, pitchHz, brightness, richness, formants, notes }
}

export function synthesizeTone(sampleRate: number, seconds: number, partials: { hz: number; gain: number }[]): Float32Array {
  const n = Math.floor(sampleRate * seconds)
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate
    let sample = 0
    for (const partial of partials) sample += partial.gain * Math.sin(2 * Math.PI * partial.hz * t)
    const env = Math.min(1, i / (sampleRate * 0.02), (n - i) / (sampleRate * 0.05))
    out[i] = sample * env
  }
  return out
}

/** A falling-then-steady sung A3 with a few harmonics. */
export function synthesizeVoiceDemo(sampleRate = 22050): Float32Array {
  return synthesizeTone(sampleRate, 2.4, [
    { hz: 220, gain: 0.45 },
    { hz: 440, gain: 0.28 },
    { hz: 660, gain: 0.18 },
    { hz: 880, gain: 0.1 },
    { hz: 1100, gain: 0.06 },
  ])
}

/** A rising chirp, the sort of gesture birdsong mode is meant to follow. */
export function synthesizeBirdDemo(sampleRate = 22050): Float32Array {
  const seconds = 1.6
  const n = Math.floor(sampleRate * seconds)
  const out = new Float32Array(n)
  let phase = 0
  for (let i = 0; i < n; i++) {
    const t = i / n
    const hz = 1800 + 2600 * t
    phase += (2 * Math.PI * hz) / sampleRate
    const env = Math.sin(Math.PI * t) * (0.7 + 0.3 * Math.sin(2 * Math.PI * 18 * t))
    out[i] = Math.sin(phase) * env * 0.6
  }
  return out
}

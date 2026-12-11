import { spectralPeaks } from './fft'
import { frequencyToNearestNote } from './notes'

export type PitchOptions = {
  /** Lowest fundamental to consider. Defaults to 50 Hz. */
  minHz?: number
  /** Highest fundamental to consider. Defaults to 1500 Hz. */
  maxHz?: number
}

/**
 * Autocorrelation pitch detector.
 * Returns the fundamental in hertz, or null when the buffer is quiet or unstable.
 * The first strong peak is preferred, so a pure sine is not reported an octave low or high.
 */
export function detectPitch(samples: Float32Array, sampleRate: number, options?: PitchOptions): number | null {
  const minHz = options?.minHz ?? 50
  const maxHz = options?.maxHz ?? 1500
  const n = samples.length
  if (n < 64 || !(sampleRate > 0)) return null
  let mean = 0
  for (let i = 0; i < n; i++) mean += samples[i]
  mean /= n
  const centered = new Float32Array(n)
  let energy = 0
  for (let i = 0; i < n; i++) {
    centered[i] = samples[i] - mean
    energy += centered[i] * centered[i]
  }
  if (energy / n < 1e-6) return null

  const minLag = Math.max(2, Math.floor(sampleRate / maxHz))
  const maxLag = Math.min(n - 3, Math.floor(sampleRate / minHz))
  if (maxLag <= minLag + 2) return null

  const corr = new Float64Array(maxLag + 1)
  let best = 0
  for (let lag = minLag; lag <= maxLag; lag++) {
    let sum = 0
    const limit = n - lag
    for (let i = 0; i < limit; i++) sum += centered[i] * centered[i + lag]
    const value = sum / limit
    corr[lag] = value
    if (value > best) best = value
  }
  if (best < (energy / n) * 0.2) return null

  const threshold = best * 0.85
  let peak = -1
  for (let lag = minLag + 1; lag < maxLag; lag++) {
    if (corr[lag] >= threshold && corr[lag] >= corr[lag - 1] && corr[lag] >= corr[lag + 1]) {
      peak = lag
      break
    }
  }
  if (peak < 0) return null
  const a = corr[peak - 1]
  const b = corr[peak]
  const c = corr[peak + 1]
  const denom = a - 2 * b + c
  const delta = denom === 0 ? 0 : (0.5 * (a - c)) / denom
  const refined = peak + delta
  if (!(refined > 0)) return null
  return sampleRate / refined
}

/**
 * Fundamental plus other spectral peaks that are close to a note and not a low harmonic
 * of that fundamental. A single sung vowel stays one pitch; a chord can return several.
 */
export function detectNotePitches(samples: Float32Array, sampleRate: number): number[] {
  const fundamental = detectPitch(samples, sampleRate)
  const peaks = spectralPeaks(samples, sampleRate, 6, 70, 1800)
  const candidates = fundamental ? [fundamental, ...peaks.map((peak) => peak.hz)] : peaks.map((peak) => peak.hz)
  const seen = new Set<number>()
  const notes: number[] = []
  for (const hz of candidates) {
    const nearest = frequencyToNearestNote(hz)
    if (Math.abs(nearest.cents) > 45) continue
    if (fundamental && hz !== fundamental) {
      const ratio = hz / fundamental
      const harmonic = Math.round(ratio)
      if (harmonic >= 2 && harmonic <= 8 && Math.abs(ratio - harmonic) < 0.035) continue
    }
    if (seen.has(nearest.midi)) continue
    seen.add(nearest.midi)
    notes.push(nearest.frequency)
  }
  return notes
}

import { hzToNm, VISIBLE_HZ_MAX, VISIBLE_HZ_MIN } from './constants'
import { midiToFrequency } from './notes'

export type OctaveShift = {
  sourceHz: number
  /** Frequency after octave shifts, pinned to the band edge when `clamped`. */
  targetHz: number
  /**
   * Exponent in `sourceHz * 2^octaves`. Positive lifts a pitch toward the light;
   * negative drops a light frequency into a musical octave.
   * When `clamped` is set, the target is the band edge rather than the pure power of two.
   */
  octaves: number
  clamped: boolean
  wavelengthNm: number
}

/**
 * Multiply `freqHz` by a power of two until it lands in `[bandMinHz, bandMaxHz]`.
 * The visible window is about 0.98 octaves wide, so a few pitch classes fall in a
 * narrow crack between the red edge and the violet edge. Those are pinned to the
 * nearer edge and reported as `clamped`.
 */
export function shiftIntoBand(freqHz: number, bandMinHz: number, bandMaxHz: number): {
  hz: number
  octaves: number
  clamped: boolean
} {
  if (!(freqHz > 0) || !Number.isFinite(freqHz)) {
    throw new Error('Frequency must be a positive finite number')
  }
  if (!(bandMaxHz > bandMinHz) || !Number.isFinite(bandMinHz) || !Number.isFinite(bandMaxHz)) {
    throw new Error('Band limits must be finite and increasing')
  }

  // The tiny subtraction keeps an exact power of two from being nudged up by ceil().
  let n = Math.ceil(Math.log2(bandMinHz / freqHz) - 1e-12)
  let shifted = freqHz * 2 ** n

  if (shifted < bandMinHz && (bandMinHz - shifted) / bandMinHz < 1e-6) {
    shifted = bandMinHz
  }

  if (shifted > bandMaxHz) {
    const lower = freqHz * 2 ** (n - 1)
    const over = Math.abs(Math.log2(shifted / bandMaxHz))
    const under = Math.abs(Math.log2(bandMinHz / Math.max(lower, Number.MIN_VALUE)))
    if (under <= over) return { hz: bandMinHz, octaves: n - 1, clamped: true }
    return { hz: bandMaxHz, octaves: n, clamped: true }
  }

  if (shifted < bandMinHz) {
    n += 1
    shifted = freqHz * 2 ** n
    if (shifted > bandMaxHz) return { hz: bandMaxHz, octaves: n, clamped: true }
  }

  return { hz: shifted, octaves: n, clamped: false }
}

/** Lift an audible (or any positive) frequency into the visible band by whole octaves. */
export function soundToLight(freqHz: number): OctaveShift {
  const shifted = shiftIntoBand(freqHz, VISIBLE_HZ_MIN, VISIBLE_HZ_MAX)
  return {
    sourceHz: freqHz,
    targetHz: shifted.hz,
    octaves: shifted.octaves,
    clamped: shifted.clamped,
    wavelengthNm: hzToNm(shifted.hz),
  }
}

/**
 * Drop a light frequency by whole octaves into one musical octave.
 * `octave` is the scientific octave of C at the bottom of that window: 4 means [C4, C5).
 */
export function lightToSound(lightHz: number, octave = 4): OctaveShift {
  const min = midiToFrequency((octave + 1) * 12)
  const max = midiToFrequency((octave + 2) * 12)
  const shifted = shiftIntoBand(lightHz, min, max)
  return {
    sourceHz: lightHz,
    targetHz: shifted.hz,
    octaves: shifted.octaves,
    clamped: shifted.clamped,
    wavelengthNm: hzToNm(lightHz),
  }
}

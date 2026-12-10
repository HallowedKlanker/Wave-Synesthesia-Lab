/** Speed of light in vacuum, metres per second. */
export const SPEED_OF_LIGHT = 299_792_458

/** ISO 16 reference pitch. */
export const A4_HZ = 440
export const A4_MIDI = 69

/**
 * Visible window used by the lab.
 * 380 nm is the violet edge, 750 nm the red edge.
 */
export const VISIBLE_NM_MIN = 380
export const VISIBLE_NM_MAX = 750

export function nmToHz(nm: number): number {
  if (!(nm > 0) || !Number.isFinite(nm)) {
    throw new Error('Wavelength must be a positive finite number of nanometres')
  }
  return SPEED_OF_LIGHT / (nm * 1e-9)
}

export function hzToNm(hz: number): number {
  if (!(hz > 0) || !Number.isFinite(hz)) {
    throw new Error('Frequency must be a positive finite number')
  }
  return (SPEED_OF_LIGHT / hz) * 1e9
}

/** Red edge: lowest visible frequency. */
export const VISIBLE_HZ_MIN = nmToHz(VISIBLE_NM_MAX)
/** Violet edge: highest visible frequency. */
export const VISIBLE_HZ_MAX = nmToHz(VISIBLE_NM_MIN)

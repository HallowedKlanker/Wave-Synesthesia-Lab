import { hzToNm, nmToHz } from './constants'
import { shiftIntoBand, soundToLight, type OctaveShift } from './spectrum'

/** Schumann cavity modes. These are the textbook frequencies, not a live magnetometer. */
export const SCHUMANN_MODES = [
  { name: 'Fundamental', hz: 7.83 },
  { name: 'Second', hz: 14.3 },
  { name: 'Third', hz: 20.8 },
  { name: 'Fourth', hz: 27.3 },
  { name: 'Fifth', hz: 33.8 },
] as const

const AUDIBLE_MIN = 110
const AUDIBLE_MAX = 220

/** Lift a sub-audible tone by whole octaves into 110–220 Hz. */
export function shiftToAudible(freqHz: number): OctaveShift {
  const shifted = shiftIntoBand(freqHz, AUDIBLE_MIN, AUDIBLE_MAX)
  return {
    sourceHz: freqHz,
    targetHz: shifted.hz,
    octaves: shifted.octaves,
    clamped: shifted.clamped,
    wavelengthNm: hzToNm(freqHz),
  }
}

export type SchumannReading = {
  name: string
  hz: number
  audibleHz: number
  audibleOctaves: number
  light: OctaveShift
  /** 0–1 model amplitude. A function of the clock, not a measurement. */
  amplitude: number
}

/**
 * A classroom model of the cavity: each mode has a slow daily swell and a faster flutter.
 * `timeSeconds` is just a clock. Nothing here was received from an antenna.
 */
export function schumannModel(timeSeconds: number): SchumannReading[] {
  return SCHUMANN_MODES.map((mode, index) => {
    const daily = 0.55 + 0.25 * Math.sin((2 * Math.PI * timeSeconds) / 86400 + index)
    const flutter = 0.12 * Math.sin((2 * Math.PI * timeSeconds) / (18 + index * 3.5) + index)
    const amplitude = Math.min(1, Math.max(0.15, daily + flutter))
    const audible = shiftToAudible(mode.hz)
    return {
      name: mode.name,
      hz: mode.hz,
      audibleHz: audible.targetHz,
      audibleOctaves: audible.octaves,
      light: soundToLight(mode.hz),
      amplitude,
    }
  })
}

export type SpectrumPreset = {
  name: string
  group: string
  hz: number
}

export const SPECTRUM_PRESETS: SpectrumPreset[] = [
  { name: 'Schumann fundamental', group: 'ELF', hz: 7.83 },
  { name: 'ELF', group: 'ELF', hz: 30 },
  { name: 'AM radio', group: 'Radio', hz: 1_000_000 },
  { name: 'FM radio', group: 'Radio', hz: 98_000_000 },
  { name: 'TV broadcast', group: 'Radio', hz: 200_000_000 },
  { name: 'Cell 850 MHz', group: 'Radio', hz: 850_000_000 },
  { name: 'Bluetooth', group: 'Radio', hz: 2_441_000_000 },
  { name: 'Wi-Fi 2.4 GHz', group: 'Radio', hz: 2_437_000_000 },
  { name: 'Microwave oven', group: 'Radio', hz: 2_450_000_000 },
  { name: 'Cell 3.5 GHz', group: 'Radio', hz: 3_500_000_000 },
  { name: 'Wi-Fi 5 GHz', group: 'Radio', hz: 5_180_000_000 },
  { name: 'Wi-Fi 6 GHz', group: 'Radio', hz: 6_000_000_000 },
  { name: 'Radar (X band)', group: 'Radio', hz: 10_000_000_000 },
  { name: 'Infrared', group: 'Light', hz: nmToHz(10_000) },
  { name: 'Red light', group: 'Light', hz: nmToHz(650) },
  { name: 'Ultraviolet', group: 'Light', hz: nmToHz(300) },
  { name: 'X-ray', group: 'Ionizing', hz: 3e17 },
  { name: 'Gamma', group: 'Ionizing', hz: 3e20 },
]

export type AnyWave = {
  inputHz: number
  light: OctaveShift
  audible: OctaveShift
}

/** Octave-equivalence of an arbitrary electromagnetic (or any) frequency. */
export function describeAnyWave(freqHz: number): AnyWave {
  return {
    inputHz: freqHz,
    light: soundToLight(freqHz),
    audible: shiftToAudible(freqHz),
  }
}

export function wavelengthInputToHz(value: number, unit: 'nm' | 'um' | 'm'): number {
  const nm = unit === 'nm' ? value : unit === 'um' ? value * 1000 : value * 1e9
  return nmToHz(nm)
}

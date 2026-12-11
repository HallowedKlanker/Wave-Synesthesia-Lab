import { shiftToAudible } from './bands'
import { soundToLight, type OctaveShift } from './spectrum'

/** Mean synodic month, Meeus. */
export const SYNODIC_MONTH_DAYS = 29.530588861

const DEG = Math.PI / 180

function sinD(degrees: number): number {
  return Math.sin(degrees * DEG)
}

function norm360(degrees: number): number {
  return ((degrees % 360) + 360) % 360
}

/** Julian day from a UTC instant. */
export function julianDay(date: Date): number {
  return date.getTime() / 86400000 + 2440587.5
}

export function dateFromJulian(jd: number): Date {
  return new Date((jd - 2440587.5) * 86400000)
}

const NEW_TERMS = [
  -0.4072, 0.17241, 0.01608, 0.01039, 0.00739, -0.00514, 0.00208, -0.00111, -0.00057, 0.00056, -0.00042, 0.00042, 0.00038,
  -0.00024, -0.00017, -0.00007, 0.00004, 0.00004, 0.00003, 0.00003, -0.00003, 0.00003, -0.00002, -0.00002, 0.00002,
]
const FULL_TERMS = [
  -0.40614, 0.17302, 0.01614, 0.01043, 0.00734, -0.00515, 0.00209, -0.00111, -0.00057, 0.00056, -0.00042, 0.00042,
  0.00038, -0.00024, -0.00017, -0.00007, 0.00004, 0.00004, 0.00003, 0.00003, -0.00003, 0.00003, -0.00002, -0.00002, 0.00002,
]
const EXTRA_TERMS = [0.000325, 0.000165, 0.000164, 0.000126, 0.00011, 0.000062, 0.00006, 0.000056, 0.000047, 0.000042, 0.00004, 0.000037, 0.000035, 0.000023]

/**
 * Instant of a lunar phase, Meeus Astronomical Algorithms chapter 49.
 * `k` is the lunation number (0 at the new moon of 2000 Jan 6). Add 0.5 for full moon.
 */
export function lunarPhaseJulian(k: number): number {
  const T = k / 1236.85
  const jde =
    2451550.09766 +
    29.530588861 * k +
    0.00015437 * T * T -
    0.00000015 * T * T * T +
    0.00000000073 * T * T * T * T
  const E = 1 - 0.002516 * T - 0.0000074 * T * T
  const M = norm360(2.5534 + 29.1053567 * k - 0.0000014 * T * T - 0.00000011 * T * T * T)
  const Mp = norm360(201.5643 + 385.81693528 * k + 0.0107582 * T * T + 0.00001238 * T * T * T - 0.000000058 * T ** 4)
  const F = norm360(160.7108 + 390.67050284 * k - 0.0016118 * T * T - 0.00000227 * T * T * T + 0.000000011 * T ** 4)
  const Om = norm360(124.7746 - 1.56375588 * k + 0.0020672 * T * T + 0.00000215 * T * T * T)
  const args = [
    sinD(Mp),
    E * sinD(M),
    sinD(2 * Mp),
    sinD(2 * F),
    E * sinD(Mp - M),
    E * sinD(Mp + M),
    E * E * sinD(2 * M),
    sinD(Mp - 2 * F),
    sinD(Mp + 2 * F),
    E * sinD(2 * Mp + M),
    sinD(3 * Mp),
    E * sinD(M + 2 * F),
    E * sinD(M - 2 * F),
    E * sinD(2 * Mp - M),
    sinD(Om),
    sinD(Mp + 2 * M),
    sinD(2 * Mp - 2 * F),
    sinD(3 * M),
    sinD(Mp + M - 2 * F),
    sinD(2 * Mp + 2 * F),
    sinD(Mp + M + 2 * F),
    sinD(Mp - M + 2 * F),
    sinD(Mp - M - 2 * F),
    sinD(3 * Mp + M),
    sinD(4 * Mp),
  ]
  const frac = ((k % 1) + 1) % 1
  const terms = Math.abs(frac - 0.5) < 1e-6 ? FULL_TERMS : NEW_TERMS
  let correction = 0
  for (let i = 0; i < terms.length; i++) correction += terms[i] * args[i]
  const extra = [
    norm360(299.77 + 0.107408 * k - 0.009173 * T * T),
    norm360(251.88 + 0.016321 * k),
    norm360(251.83 + 26.651886 * k),
    norm360(349.42 + 36.412478 * k),
    norm360(84.66 + 18.206239 * k),
    norm360(141.74 + 53.303771 * k),
    norm360(207.17 + 2.453732 * k),
    norm360(154.84 + 7.30686 * k),
    norm360(34.52 + 27.261239 * k),
    norm360(207.19 + 0.121824 * k),
    norm360(291.34 + 1.844379 * k),
    norm360(161.72 + 24.198154 * k),
    norm360(239.56 + 25.513099 * k),
    norm360(331.55 + 3.592518 * k),
  ]
  for (let i = 0; i < EXTRA_TERMS.length; i++) correction += EXTRA_TERMS[i] * sinD(extra[i])
  return jde + correction
}

function lunationNear(jd: number, offset: number): number {
  return Math.round((jd - 2451550.09766) / SYNODIC_MONTH_DAYS - offset)
}

function nextPhase(date: Date, offset: number): Date {
  const jd = julianDay(date)
  let k = lunationNear(jd, offset) + offset
  let instant = lunarPhaseJulian(k)
  if (instant <= jd + 1e-6) {
    k += 1
    instant = lunarPhaseJulian(k)
  }
  while (instant <= jd + 1e-6) {
    k += 1
    instant = lunarPhaseJulian(k)
  }
  return dateFromJulian(instant)
}

export function nextNewMoon(date: Date): Date {
  return nextPhase(date, 0)
}

export function nextFullMoon(date: Date): Date {
  return nextPhase(date, 0.5)
}

export function previousNewMoon(date: Date): Date {
  const next = nextNewMoon(date)
  const k = lunationNear(julianDay(next), 0)
  return dateFromJulian(lunarPhaseJulian(k - 1))
}

export type MoonPhaseName =
  | 'New'
  | 'Waxing crescent'
  | 'First quarter'
  | 'Waxing gibbous'
  | 'Full'
  | 'Waning gibbous'
  | 'Last quarter'
  | 'Waning crescent'

export type MoonState = {
  name: MoonPhaseName
  /** 0 at new, 0.5 at full. */
  fraction: number
  /** Days since the previous new moon. */
  ageDays: number
  /** Illuminated fraction, 0–1. */
  illumination: number
  nextNew: Date
  nextFull: Date
  /** Synodic-month frequency, 1 / month. */
  cycleHz: number
  audibleHz: number
  audibleOctaves: number
  light: OctaveShift
}

function phaseName(fraction: number): MoonPhaseName {
  const f = ((fraction % 1) + 1) % 1
  if (f < 0.03 || f > 0.97) return 'New'
  if (f < 0.22) return 'Waxing crescent'
  if (f < 0.28) return 'First quarter'
  if (f < 0.47) return 'Waxing gibbous'
  if (f < 0.53) return 'Full'
  if (f < 0.72) return 'Waning gibbous'
  if (f < 0.78) return 'Last quarter'
  return 'Waning crescent'
}

export function moonState(date: Date): MoonState {
  const previous = previousNewMoon(new Date(date.getTime() + 1000))
  const ageDays = (date.getTime() - previous.getTime()) / 86400000
  const fraction = ageDays / SYNODIC_MONTH_DAYS
  const illumination = (1 - Math.cos(2 * Math.PI * fraction)) / 2
  const cycleHz = 1 / (SYNODIC_MONTH_DAYS * 86400)
  const audible = shiftToAudible(cycleHz)
  return {
    name: phaseName(fraction),
    fraction,
    ageDays,
    illumination,
    nextNew: nextNewMoon(date),
    nextFull: nextFullMoon(date),
    cycleHz,
    audibleHz: audible.targetHz,
    audibleOctaves: audible.octaves,
    light: soundToLight(cycleHz),
  }
}
